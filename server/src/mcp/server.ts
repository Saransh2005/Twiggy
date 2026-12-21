import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { Request, Response } from 'express';
import { z } from 'zod';
import { getUserFromBearerHeader } from '../auth/auth.js';
import {
  addToCart,
  cancelOrder,
  getMenu,
  GuardrailError,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  viewCart,
} from '../services/commerce.js';
import { User } from '../types.js';

function okResult(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
    structuredContent: data as Record<string, unknown>,
  };
}

function errResult(err: unknown) {
  const payload =
    err instanceof GuardrailError
      ? { error: err.message, code: err.code }
      : { error: err instanceof Error ? err.message : 'Unknown error', code: 'INTERNAL_ERROR' };
  return {
    isError: true,
    content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
  };
}

export function createUserMcpServer(user: User): McpServer {
  const server = new McpServer({
    name: 'twiggy-genie-mcp',
    version: '1.0.0',
  });

  // 1. search_restaurants
  server.registerTool(
    'search_restaurants',
    {
      description:
        'Search open restaurants in the user city with optional cuisine, veg, price, rating, spice, and ETA filters. Automatically respects user diet and allergen profile.',
      inputSchema: {
        query: z.string().optional().describe('Keyword matching restaurant name, cuisine, or dish name'),
        city: z.string().optional().describe('City override (defaults to user profile city)'),
        cuisine: z.string().optional().describe('Cuisine filter, e.g. South Indian, Biryani, Chinese'),
        veg_only: z.boolean().optional().describe('Filter to strictly vegetarian dishes'),
        max_price: z.number().positive().optional().describe('Maximum dish price in INR'),
        min_rating: z.number().min(1).max(5).optional().describe('Minimum restaurant rating'),
        max_eta_minutes: z.number().positive().optional().describe('Maximum total delivery ETA in minutes'),
        min_spice: z.number().int().min(1).max(5).optional().describe('Minimum spice level (1-5)'),
        max_spice: z.number().int().min(1).max(5).optional().describe('Maximum spice level (1-5)'),
        include_closed: z.boolean().optional().describe('Include closed restaurants in results'),
        limit: z.number().int().min(1).max(30).optional().describe('Max restaurants to return'),
      },
    },
    async (args) => {
      try {
        const restaurants = searchRestaurants(user, args);
        return okResult({
          city: args.city || user.city,
          user_diet: user.diet,
          user_allergens: user.allergens,
          count: restaurants.length,
          restaurants,
        });
      } catch (err) {
        return errResult(err);
      }
    }
  );

  // 2. get_menu
  server.registerTool(
    'get_menu',
    {
      description:
        'Get the full menu of a restaurant by restaurant_id, including dish prices, spice levels, allergens, and computed delivery ETA.',
      inputSchema: {
        restaurant_id: z.string().min(1).describe('Restaurant ID, e.g. R001'),
        safe_only: z.boolean().optional().describe('If true, return only dishes matching user diet and free of user allergens'),
        query: z.string().optional().describe('Filter dishes by name'),
        max_price: z.number().positive().optional().describe('Maximum dish price in INR'),
        min_spice: z.number().int().min(1).max(5).optional().describe('Minimum spice level (1-5)'),
        max_spice: z.number().int().min(1).max(5).optional().describe('Maximum spice level (1-5)'),
      },
    },
    async (args) => {
      try {
        const menu = getMenu(user, args.restaurant_id, {
          safe_only: args.safe_only,
          query: args.query,
          max_price: args.max_price,
          min_spice: args.min_spice,
          max_spice: args.max_spice,
        });
        return okResult(menu);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  // 3. add_to_cart
  server.registerTool(
    'add_to_cart',
    {
      description:
        'Add a dish to the user cart. Enforces diet, allergen, and open-restaurant guardrails in code.',
      inputSchema: {
        dish_id: z.string().min(1).describe('Dish ID, e.g. D0001'),
        quantity: z.number().int().min(1).max(50).default(1).describe('Quantity to add'),
        replace_cart: z.boolean().optional().describe('If true, clears existing items from another restaurant before adding'),
      },
    },
    async (args) => {
      try {
        const cart = addToCart(user, args.dish_id, args.quantity ?? 1, {
          replace_cart: args.replace_cart,
        });
        return okResult(cart);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  // 4. view_cart
  server.registerTool(
    'view_cart',
    {
      description: 'View the current user cart, item breakdown, total amount in INR, and estimated delivery ETA.',
      inputSchema: {},
    },
    async () => {
      try {
        return okResult(viewCart(user));
      } catch (err) {
        return errResult(err);
      }
    }
  );

  // 5. preview_order
  server.registerTool(
    'preview_order',
    {
      description:
        'Preview the current cart order and generate an unexpired confirmation_id required by place_order. Flags orders above ₹2,000 for explicit re-confirmation.',
      inputSchema: {},
    },
    async () => {
      try {
        const preview = previewOrder(user);
        return okResult(preview);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  // 6. place_order
  server.registerTool(
    'place_order',
    {
      description:
        'Place an order using a valid, unexpired confirmation_id from preview_order. Orders above ₹2,000 require high_value_confirmed=true after explicit user confirmation.',
      inputSchema: {
        confirmation_id: z.string().min(1).describe('Confirmation ID returned by preview_order'),
        high_value_confirmed: z
          .boolean()
          .optional()
          .describe('Must be true when total_amount > 2000 and user explicitly confirmed'),
      },
    },
    async (args) => {
      try {
        const order = placeOrder(user, args.confirmation_id, {
          high_value_confirmed: args.high_value_confirmed,
        });
        return okResult({ order });
      } catch (err) {
        return errResult(err);
      }
    }
  );

  // 7. track_order
  server.registerTool(
    'track_order',
    {
      description: 'Track the current status (PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED) of an order.',
      inputSchema: {
        order_id: z.string().min(1).describe('Order ID, e.g. ORD-1234ABCD'),
      },
    },
    async (args) => {
      try {
        const order = trackOrder(user, args.order_id);
        return okResult({ order });
      } catch (err) {
        return errResult(err);
      }
    }
  );

  // 8. cancel_order
  server.registerTool(
    'cancel_order',
    {
      description: 'Cancel an active order if it has not yet gone out for delivery or been delivered.',
      inputSchema: {
        order_id: z.string().min(1).describe('Order ID to cancel'),
      },
    },
    async (args) => {
      try {
        const order = cancelOrder(user, args.order_id);
        return okResult({ order });
      } catch (err) {
        return errResult(err);
      }
    }
  );

  return server;
}

export async function handleMcpRequest(req: Request, res: Response): Promise<void> {
  const user = getUserFromBearerHeader(req.headers.authorization);
  if (!user) {
    res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: 'Unauthorized: valid Bearer token required' },
      id: null,
    });
    return;
  }

  const server = createUserMcpServer(user);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on('close', () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('MCP transport error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal MCP server error' },
        id: null,
      });
    }
  }
}
