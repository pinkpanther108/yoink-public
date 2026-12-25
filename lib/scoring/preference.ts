import { db } from '@/lib/db/client';

const LIKE_WEIGHT = 0.5;
const PASS_WEIGHT = 0.3;

interface SwipeWithAttributes {
  direction: 'right' | 'left';
  attributes: Record<string, string>;
}

export async function computeWeightMap(userId: string): Promise<{ weights: Record<string, number>; swipeCount: number }> {
  const { rows } = await db.query<SwipeWithAttributes>(
    `SELECT s.direction, p.attributes
     FROM swipes s
     JOIN products p ON p.id = s.product_id
     WHERE s.user_id = $1
     ORDER BY s.swiped_at ASC`,
    [userId]
  );

  const weights: Record<string, number> = {};

  for (const row of rows) {
    const delta = row.direction === 'right' ? LIKE_WEIGHT : -PASS_WEIGHT;
    for (const [key, value] of Object.entries(row.attributes)) {
      const tag = `${key}:${value}`;
      weights[tag] = (weights[tag] ?? 0) + delta;
    }
  }

  return { weights, swipeCount: rows.length };
}

export function scoreProduct(attributes: Record<string, string>, weights: Record<string, number>): number {
  let score = 0;
  for (const [key, value] of Object.entries(attributes)) {
    const tag = `${key}:${value}`;
    score += weights[tag] ?? 0;
  }
  return score;
}
