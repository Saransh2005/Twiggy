import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth } from '../auth/auth.js';
import {
  addToCart,
  cancelOrder,
  clearCart,
  getMenu,
  GuardrailError,
  listUserOrders,
  orderEvents,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  updateCartItemQuantity,
  viewCart,
} from '../services/commerce.js';
import { getDb } from '../db/index.js';
import { Order } from '../types.js';
import {
  geocodeLocation,
  getLiveCityWeather,
  getLiveImageForRestaurant,
  reverseGeocodeLocation,
  searchLiveMeals,
  syncLiveNearbyRestaurants,
} from '../services/liveApis.js';

const router = Router();

function handleError(res: import('express').Response, err: unknown): void {
  if (err instanceof GuardrailError) {
    res.status(400).json({ error: err.message, code: err.code });
    return;
  }
  if (err instanceof Error) {
    res.status(404).json({ error: err.message });
    return;
  }
  res.status(500).json({ error: 'Internal server error' });
}

router.get('/restaurants', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const q = req.query;
    const user = req.user!;
    if (!q.city) {
      await syncLiveNearbyRestaurants(user.lat, user.lng, user.city);
    }
    const results = searchRestaurants(user, {
      query: q.query ? String(q.query) : undefined,
      city: q.city ? String(q.city) : undefined,
      cuisine: q.cuisine ? String(q.cuisine) : undefined,
      veg_only: q.veg_only === 'true',
      max_price: q.max_price ? Number(q.max_price) : undefined,
      min_rating: q.min_rating ? Number(q.min_rating) : undefined,
      max_eta_minutes: q.max_eta_minutes ? Number(q.max_eta_minutes) : undefined,
      min_spice: q.min_spice ? Number(q.min_spice) : undefined,
      max_spice: q.max_spice ? Number(q.max_spice) : undefined,
      exclude_allergen: q.exclude_allergen ? String(q.exclude_allergen) : undefined,
      include_closed: q.include_closed === 'true',
      limit: q.limit ? Number(q.limit) : 15,
    });
    const enriched = await Promise.all(
      results.map(async (r) => ({
        ...r,
        image_url: await getLiveImageForRestaurant(r.cuisine, r.id),
      }))
    );
    res.json({ restaurants: enriched });
  } catch (err) {
    handleError(res, err);
  }
});

router.get('/live/weather', requireAuth, async (req: AuthenticatedRequest, res) => {
  const city = req.query.city ? String(req.query.city) : req.user!.city;
  const weather = await getLiveCityWeather(city);
  res.json({ weather });
});

router.get('/live/meals', requireAuth, async (req: AuthenticatedRequest, res) => {
  const q = req.query.q ? String(req.query.q) : '';
  const meals = await searchLiveMeals(q);
  res.json({ meals });
});

router.get('/live/geocode', requireAuth, async (req: AuthenticatedRequest, res) => {
  const q = req.query.q ? String(req.query.q) : '';
  const places = await geocodeLocation(q);
  res.json({ places });
});

router.get('/live/reverse-geocode', requireAuth, async (req: AuthenticatedRequest, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    res.status(400).json({ error: 'Valid lat and lng required' });
    return;
  }
  const place = await reverseGeocodeLocation(lat, lng);
  res.json({ place });
});

router.get('/restaurants/:id/menu', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const q = req.query;
    const menu = getMenu(req.user!, String(req.params.id), {
      safe_only: q.safe_only === 'true',
      query: q.query ? String(q.query) : undefined,
      max_price: q.max_price ? Number(q.max_price) : undefined,
      min_spice: q.min_spice ? Number(q.min_spice) : undefined,
      max_spice: q.max_spice ? Number(q.max_spice) : undefined,
    });
    res.json(menu);
  } catch (err) {
    handleError(res, err);
  }
});

router.get('/cart', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json(viewCart(req.user!));
});

const addToCartSchema = z.object({
  dish_id: z.string().min(1),
  quantity: z.number().int().min(1).max(50).default(1),
  replace_cart: z.boolean().optional(),
});

router.post('/cart/items', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = addToCartSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid cart item payload', details: parsed.error.flatten() });
    return;
  }
  try {
    const cart = addToCart(req.user!, parsed.data.dish_id, parsed.data.quantity, {
      replace_cart: parsed.data.replace_cart,
    });
    res.json(cart);
  } catch (err) {
    handleError(res, err);
  }
});

router.patch('/cart/items/:dishId', requireAuth, (req: AuthenticatedRequest, res) => {
  const quantity = Number(req.body?.quantity);
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 50) {
    res.status(400).json({ error: 'Invalid quantity' });
    return;
  }
  try {
    const cart = updateCartItemQuantity(req.user!, String(req.params.dishId), quantity);
    res.json(cart);
  } catch (err) {
    handleError(res, err);
  }
});

router.delete('/cart', requireAuth, (req: AuthenticatedRequest, res) => {
  clearCart(req.user!);
  res.json(viewCart(req.user!));
});

router.post('/orders/preview', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const preview = previewOrder(req.user!);
    res.json(preview);
  } catch (err) {
    handleError(res, err);
  }
});

const placeOrderSchema = z.object({
  confirmation_id: z.string().min(1),
  high_value_confirmed: z.boolean().optional(),
});

router.post('/orders', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = placeOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'confirmation_id is required', details: parsed.error.flatten() });
    return;
  }
  try {
    const order = placeOrder(req.user!, parsed.data.confirmation_id, {
      high_value_confirmed: parsed.data.high_value_confirmed,
    });
    res.status(201).json({ order });
  } catch (err) {
    handleError(res, err);
  }
});

router.get('/orders', requireAuth, (req: AuthenticatedRequest, res) => {
  const orders = listUserOrders(req.user!);
  res.json({ orders });
});

router.get('/orders/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const order = trackOrder(req.user!, String(req.params.id));
    res.json({ order });
  } catch (err) {
    handleError(res, err);
  }
});

router.post('/orders/:id/cancel', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const order = cancelOrder(req.user!, String(req.params.id));
    res.json({ order });
  } catch (err) {
    handleError(res, err);
  }
});

router.post('/orders/:id/reorder', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const order = trackOrder(req.user!, String(req.params.id));
    clearCart(req.user!);
    const skipped: Array<{ dish_name: string; reason: string }> = [];
    for (const item of order.items) {
      try {
        addToCart(req.user!, item.dish_id, item.quantity);
      } catch (err) {
        skipped.push({ dish_name: item.dish_name, reason: err instanceof Error ? err.message : 'Skipped' });
      }
    }
    res.json({ cart: viewCart(req.user!), skipped });
  } catch (err) {
    handleError(res, err);
  }
});

// G3: Live order tracking via Server-Sent Events (SSE)
router.get('/orders/:id/stream', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const orderId = String(req.params.id);
    const initial = trackOrder(req.user!, orderId);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    res.write(`data: ${JSON.stringify({ type: 'status', order: initial })}\n\n`);

    const onUpdate = (updated: Order) => {
      res.write(`data: ${JSON.stringify({ type: 'status', order: updated })}\n\n`);
      if (updated.status === 'DELIVERED' || updated.status === 'CANCELLED') {
        cleanup();
        res.end();
      }
    };

    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 15000);

    const cleanup = () => {
      clearInterval(keepAlive);
      orderEvents.off(`order:${orderId}`, onUpdate);
    };

    orderEvents.on(`order:${orderId}`, onUpdate);
    req.on('close', cleanup);
  } catch (err) {
    handleError(res, err);
  }
});

// Bonus: Group orders via shared link
router.post('/group-carts', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const groupId = `grp_${crypto.randomUUID().slice(0, 8)}`;
  const restaurantId = req.body?.restaurant_id ? String(req.body.restaurant_id) : null;
  db.prepare('INSERT INTO group_carts (id, host_user_id, restaurant_id, created_at) VALUES (?, ?, ?, ?)').run(
    groupId,
    req.user!.id,
    restaurantId,
    new Date().toISOString()
  );
  res.status(201).json({ group_id: groupId, share_path: `/?group=${groupId}` });
});

router.get('/group-carts/:groupId', (req, res) => {
  const db = getDb();
  const group = db.prepare('SELECT * FROM group_carts WHERE id = ?').get(String(req.params.groupId)) as
    | Record<string, unknown>
    | undefined;
  if (!group) {
    res.status(404).json({ error: 'Group cart not found' });
    return;
  }
  const items = db
    .prepare(
      `
      SELECT g.id, g.participant_name, g.dish_id, g.quantity, d.name as dish_name, d.price, d.veg_type, d.restaurant_id, r.name as restaurant_name
      FROM group_cart_items g
      JOIN dishes d ON g.dish_id = d.id
      JOIN restaurants r ON d.restaurant_id = r.id
      WHERE g.group_id = ?
      ORDER BY g.created_at ASC
    `
    )
    .all(String(req.params.groupId));
  res.json({ group, items });
});

router.post('/group-carts/:groupId/items', (req, res) => {
  const db = getDb();
  const groupId = String(req.params.groupId);
  const group = db.prepare('SELECT * FROM group_carts WHERE id = ?').get(groupId) as
    | { id: string; restaurant_id: string | null }
    | undefined;
  if (!group) {
    res.status(404).json({ error: 'Group cart not found' });
    return;
  }
  const participantName = String(req.body?.participant_name || 'Friend').slice(0, 40);
  const dishId = String(req.body?.dish_id || '');
  const quantity = Math.max(1, Math.min(20, Number(req.body?.quantity || 1)));

  const dish = db.prepare('SELECT id, restaurant_id FROM dishes WHERE id = ?').get(dishId) as
    | { id: string; restaurant_id: string }
    | undefined;
  if (!dish) {
    res.status(404).json({ error: 'Dish not found' });
    return;
  }
  if (group.restaurant_id && group.restaurant_id !== dish.restaurant_id) {
    res.status(400).json({ error: 'Group order is locked to a different restaurant' });
    return;
  }
  if (!group.restaurant_id) {
    db.prepare('UPDATE group_carts SET restaurant_id = ? WHERE id = ?').run(dish.restaurant_id, groupId);
  }
  db.prepare(
    'INSERT INTO group_cart_items (id, group_id, participant_name, dish_id, quantity, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(`gci_${crypto.randomUUID().slice(0, 8)}`, groupId, participantName, dishId, quantity, new Date().toISOString());

  res.status(201).json({ ok: true });
});

router.post('/group-carts/:groupId/import', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const groupId = String(req.params.groupId);
  const items = db
    .prepare('SELECT dish_id, quantity FROM group_cart_items WHERE group_id = ?')
    .all(groupId) as Array<{ dish_id: string; quantity: number }>;
  const skipped: Array<{ dish_id: string; reason: string }> = [];
  for (const item of items) {
    try {
      addToCart(req.user!, item.dish_id, item.quantity);
    } catch (err) {
      skipped.push({ dish_id: item.dish_id, reason: err instanceof Error ? err.message : 'Skipped' });
    }
  }
  res.json({ cart: viewCart(req.user!), skipped });
});

export default router;
