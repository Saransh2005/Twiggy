import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth } from '../auth/auth.js';
import { runGenieAgent } from '../agent/genie.js';
import { viewCart } from '../services/commerce.js';

const router = Router();

const chatSchema = z.object({
  messages: z.array(
    z.object({
      role: z.enum(['user', 'assistant']),
      content: z.string(),
    })
  ),
});

router.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat payload', details: parsed.error.flatten() });
    return;
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const forwardedHost = req.headers['x-forwarded-host'];
  const forwardedProto = req.headers['x-forwarded-proto'] || 'https';
  const mcpBaseUrl = process.env.VERCEL
    ? `${forwardedProto}://${forwardedHost || process.env.VERCEL_URL}`
    : `http://127.0.0.1:${req.socket.localPort || process.env.PORT || 3000}`;

  const wantsStream = req.headers.accept?.includes('text/event-stream') || req.query.stream === 'true';

  if (wantsStream) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const result = await runGenieAgent(req.user!, mcpBaseUrl, token, parsed.data.messages, {
        onToolStart: (name, args) => sendEvent('tool_start', { name, args }),
        onToolResult: (trace) => {
          sendEvent('tool_result', trace);
          if (['add_to_cart', 'view_cart', 'place_order'].includes(trace.name)) {
            sendEvent('cart', viewCart(req.user!));
          }
        },
        onToken: (chunk) => sendEvent('token', { text: chunk }),
      });

      sendEvent('done', {
        reply: result.reply,
        toolTraces: result.toolTraces,
        usage: result.usage,
        cart: viewCart(req.user!),
      });
      res.end();
    } catch (err) {
      sendEvent('error', { error: err instanceof Error ? err.message : 'Agent error' });
      res.end();
    }
    return;
  }

  try {
    const result = await runGenieAgent(req.user!, mcpBaseUrl, token, parsed.data.messages);
    res.json({
      ...result,
      cart: viewCart(req.user!),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Agent error' });
  }
});

export default router;
