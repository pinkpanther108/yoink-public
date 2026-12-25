import { db } from '@/lib/db/client';

export interface Swipe {
  id: string;
  user_id: string;
  product_id: string;
  direction: 'right' | 'left';
  swiped_at: string;
}

// Phase 2+: swipe read/write helpers
export async function recordSwipe(userId: string, productId: string, direction: 'right' | 'left'): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO swipes (user_id, product_id, direction)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, product_id) DO UPDATE SET direction = EXCLUDED.direction
     RETURNING id`,
    [userId, productId, direction]
  );
  return rows[0].id;
}

export async function getSwipesForUser(userId: string): Promise<Swipe[]> {
  const { rows } = await db.query<Swipe>(
    `SELECT * FROM swipes WHERE user_id = $1 ORDER BY swiped_at DESC`,
    [userId]
  );
  return rows;
}
