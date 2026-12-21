import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { McpUserClient } from '../src/agent/mcpClient.js';
import { stepOrderSimulator } from '../src/services/simulator.js';
import { getDb } from '../src/db/index.js';

let server: http.Server;
let baseUrl: string;

before(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

async function getEvalToken(profile: Record<string, unknown>): Promise<string> {
  const res = await fetch(`${baseUrl}/api/eval/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  });
  assert.equal(res.status, 201);
  const data = (await res.json()) as { token: string };
  assert.ok(data.token);
  return data.token;
}

describe('Twiggy Genie API, MCP & Guardrails', () => {
  it('enforces auth on /mcp and lists all 8 required tools', async () => {
    const unauth = await fetch(`${baseUrl}/mcp`, { method: 'POST' });
    assert.equal(unauth.status, 401);

    const token = await getEvalToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 500 });
    const mcp = new McpUserClient(baseUrl, token);
    const tools = await mcp.listTools();
    const names = tools.map((t) => t.name).sort();
    assert.deepEqual(names, [
      'add_to_cart',
      'cancel_order',
      'get_menu',
      'place_order',
      'preview_order',
      'search_restaurants',
      'track_order',
      'view_cart',
    ]);
  });

  it('enforces diet and allergen guardrails in code', async () => {
    const token = await getEvalToken({ diet: 'veg', allergens: ['peanut'], city: 'Bengaluru', budget: 500 });
    const mcp = new McpUserClient(baseUrl, token);

    // D0002 is Chettinad Chicken (nonveg) -> must fail
    const nonvegRes = await mcp.callTool('add_to_cart', { dish_id: 'D0002', quantity: 1 });
    assert.equal(nonvegRes.isError, true);
    assert.match(JSON.stringify(nonvegRes.result), /DIET_VIOLATION/);

    // Find any dish with peanut allergen -> must fail
    const db = getDb();
    const peanutDish = db
      .prepare("SELECT id FROM dishes WHERE allergens LIKE '%peanut%' AND veg_type = 'veg' LIMIT 1")
      .get() as { id: string };
    const allergenRes = await mcp.callTool('add_to_cart', { dish_id: peanutDish.id, quantity: 1 });
    assert.equal(allergenRes.isError, true);
    assert.match(JSON.stringify(allergenRes.result), /ALLERGEN_CONFLICT/);
  });

  it('blocks orders from closed restaurants', async () => {
    const token = await getEvalToken({ diet: 'nonveg', allergens: [], city: 'Bengaluru', budget: 500 });
    const mcp = new McpUserClient(baseUrl, token);
    const db = getDb();
    const closedDish = db
      .prepare('SELECT d.id FROM dishes d JOIN restaurants r ON d.restaurant_id = r.id WHERE r.is_open = 0 LIMIT 1')
      .get() as { id: string };
    const res = await mcp.callTool('add_to_cart', { dish_id: closedDish.id, quantity: 1 });
    assert.equal(res.isError, true);
    assert.match(JSON.stringify(res.result), /RESTAURANT_CLOSED/);
  });

  it('requires valid confirmation_id from preview_order and high-value ack > 2000', async () => {
    const token = await getEvalToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 5000 });
    const mcp = new McpUserClient(baseUrl, token);

    // D0001 is Mysore Masala Dosa (veg, no allergens, R001 is open, price 343)
    const addRes = await mcp.callTool('add_to_cart', { dish_id: 'D0001', quantity: 7 }); // 7 * 343 = 2401 > 2000
    assert.equal(addRes.isError, false);

    // Invalid confirmation id must fail
    const badPlace = await mcp.callTool('place_order', { confirmation_id: 'conf_fake' });
    assert.equal(badPlace.isError, true);

    const prev = await mcp.callTool('preview_order', {});
    assert.equal(prev.isError, false);
    const previewData = prev.result as { confirmation_id: string; requires_high_value_ack: boolean };
    assert.equal(previewData.requires_high_value_ack, true);

    // Without high_value_confirmed=true must fail
    const unconfirmed = await mcp.callTool('place_order', { confirmation_id: previewData.confirmation_id });
    assert.equal(unconfirmed.isError, true);
    assert.match(JSON.stringify(unconfirmed.result), /HIGH_VALUE_CONFIRMATION_REQUIRED/);

    // With high_value_confirmed=true succeeds
    const placed = await mcp.callTool('place_order', {
      confirmation_id: previewData.confirmation_id,
      high_value_confirmed: true,
    });
    assert.equal(placed.isError, false);
    const orderId = (placed.result as { order: { id: string; status: string } }).order.id;
    assert.equal((placed.result as { order: { status: string } }).order.status, 'PLACED');

    // Simulator steps order lifecycle
    stepOrderSimulator();
    const tracked = await mcp.callTool('track_order', { order_id: orderId });
    assert.equal((tracked.result as { order: { status: string } }).order.status, 'ACCEPTED');

    // Cancel order
    const cancelled = await mcp.callTool('cancel_order', { order_id: orderId });
    assert.equal((cancelled.result as { order: { status: string } }).order.status, 'CANCELLED');
  });
});
