import { db } from '@/lib/db/client';

export interface User {
  id: string;
  email: string;
  budget_min: number;
  budget_max: number;
  categories: string[];
  address: Record<string, string>;
  created_at: string;
}

// Phase 1+: user helpers
export async function getUser(userId: string): Promise<User | null> {
  const { rows } = await db.query<User>(
    `SELECT * FROM users WHERE id = $1`,
    [userId]
  );
  return rows[0] ?? null;
}
