import { db } from '@/lib/db/client';

export interface Product {
  id: string;
  title: string;
  price: number;
  image_url: string;
  product_url: string;
  retailer: string;
  attributes: Record<string, string>;
  ingested_at: string;
}

// Phase 2+: product read/write helpers
export async function getUnswipedProducts(userId: string, limit = 100): Promise<Product[]> {
  const { rows } = await db.query<Product>(
    `SELECT p.* FROM products p
     WHERE p.id NOT IN (
       SELECT product_id FROM swipes WHERE user_id = $1
     )
     LIMIT $2`,
    [userId, limit]
  );
  return rows;
}

export async function upsertProduct(product: Omit<Product, 'id' | 'ingested_at'>): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO products (title, price, image_url, product_url, retailer, attributes)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (product_url) DO UPDATE
       SET title = EXCLUDED.title,
           price = EXCLUDED.price,
           image_url = EXCLUDED.image_url,
           attributes = EXCLUDED.attributes
     RETURNING id`,
    [product.title, product.price, product.image_url, product.product_url, product.retailer, JSON.stringify(product.attributes)]
  );
  return rows[0].id;
}

export async function countUnswipedProducts(userId: string): Promise<number> {
  const { rows } = await db.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM products
     WHERE id NOT IN (SELECT product_id FROM swipes WHERE user_id = $1)`,
    [userId]
  );
  return parseInt(rows[0].count, 10);
}
