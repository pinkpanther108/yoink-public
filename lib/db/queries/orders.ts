import { db } from '@/lib/db/client';

export type OrderStatus = 'pending' | 'cancelled' | 'in_progress' | 'confirmed' | 'failed';

export interface Order {
  id: string;
  user_id: string;
  product_id: string;
  status: OrderStatus;
  tinyfish_run_id: string | null;
  cancel_deadline: string | null;
  confirmation_data: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

// Phase 2+: order helpers
export async function createOrder(userId: string, productId: string): Promise<Order> {
  const { rows } = await db.query<Order>(
    `INSERT INTO orders (user_id, product_id, status, cancel_deadline)
     VALUES ($1, $2, 'pending', now() + interval '60 seconds')
     RETURNING *`,
    [userId, productId]
  );
  return rows[0];
}

export async function getOrder(orderId: string): Promise<Order | null> {
  const { rows } = await db.query<Order>(
    `SELECT * FROM orders WHERE id = $1`,
    [orderId]
  );
  return rows[0] ?? null;
}

export async function cancelOrder(orderId: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE orders SET status = 'cancelled', updated_at = now()
     WHERE id = $1 AND status = 'pending' AND cancel_deadline > now()`,
    [orderId]
  );
  return (rowCount ?? 0) > 0;
}

// Atomic claim: sets tinyfish_run_id = 'claiming' to prevent double-fire
export async function claimExpiredOrders(): Promise<Order[]> {
  const { rows } = await db.query<Order>(
    `UPDATE orders SET tinyfish_run_id = 'claiming', updated_at = now()
     WHERE status = 'pending'
       AND cancel_deadline < now()
       AND tinyfish_run_id IS NULL
     RETURNING *`
  );
  return rows;
}

export async function updateOrderRunId(orderId: string, runId: string): Promise<void> {
  await db.query(
    `UPDATE orders SET tinyfish_run_id = $1, status = 'in_progress', updated_at = now()
     WHERE id = $2`,
    [runId, orderId]
  );
}

export async function getInProgressOrders(): Promise<Order[]> {
  const { rows } = await db.query<Order>(
    `SELECT * FROM orders WHERE status = 'in_progress' AND tinyfish_run_id IS NOT NULL AND tinyfish_run_id != 'claiming'`
  );
  return rows;
}

export async function resolveOrder(orderId: string, status: 'confirmed' | 'failed', confirmationData?: Record<string, unknown>): Promise<void> {
  await db.query(
    `UPDATE orders SET status = $1, confirmation_data = $2, updated_at = now()
     WHERE id = $3`,
    [status, JSON.stringify(confirmationData ?? null), orderId]
  );
}
