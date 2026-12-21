import { getDb } from '../db/index.js';
import { Order, OrderStatus } from '../types.js';
import { orderEvents } from './commerce.js';

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  PLACED: 'ACCEPTED',
  ACCEPTED: 'PREPARING',
  PREPARING: 'OUT_FOR_DELIVERY',
  OUT_FOR_DELIVERY: 'DELIVERED',
};

let simulatorTimer: NodeJS.Timeout | null = null;

export function stepOrderSimulator(): number {
  const db = getDb();
  const activeOrders = db
    .prepare("SELECT * FROM orders WHERE status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY')")
    .all() as Record<string, unknown>[];

  let updatedCount = 0;
  const now = new Date().toISOString();

  for (const row of activeOrders) {
    const currentStatus = row.status as OrderStatus;
    const nextStatus = NEXT_STATUS[currentStatus];
    if (!nextStatus) continue;

    db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').run(nextStatus, now, String(row.id));

    const updatedOrder: Order = {
      id: String(row.id),
      user_id: String(row.user_id),
      restaurant_id: String(row.restaurant_id),
      restaurant_name: String(row.restaurant_name),
      items: JSON.parse(String(row.items_json || '[]')),
      total_amount: Number(row.total_amount),
      delivery_address: String(row.delivery_address),
      eta_minutes: Number(row.eta_minutes),
      status: nextStatus,
      confirmation_id: String(row.confirmation_id),
      created_at: String(row.created_at),
      updated_at: now,
    };

    orderEvents.emit(`order:${updatedOrder.id}`, updatedOrder);
    orderEvents.emit(`user:${updatedOrder.user_id}:orders`, updatedOrder);
    updatedCount++;
  }

  return updatedCount;
}

export function startOrderSimulator(intervalMs = Number(process.env.ORDER_SIMULATOR_INTERVAL_MS || 4000)): void {
  if (simulatorTimer) return;
  simulatorTimer = setInterval(() => {
    try {
      stepOrderSimulator();
    } catch (err) {
      console.error('Order simulator tick error:', err);
    }
  }, intervalMs);
  simulatorTimer.unref();
}

export function stopOrderSimulator(): void {
  if (simulatorTimer) {
    clearInterval(simulatorTimer);
    simulatorTimer = null;
  }
}
