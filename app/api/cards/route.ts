import { NextRequest, NextResponse } from 'next/server';
import { getUnswipedProducts } from '@/lib/db/queries/products';
import { computeWeightMap, scoreProduct } from '@/lib/scoring/preference';

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get('userId');
  if (!userId) {
    return NextResponse.json({ error: 'userId required' }, { status: 400 });
  }

  const [candidates, { weights, swipeCount }] = await Promise.all([
    getUnswipedProducts(userId, 100),
    computeWeightMap(userId),
  ]);

  const scored = candidates
    .map(p => ({ ...p, _score: scoreProduct(p.attributes, weights) }))
    .sort((a, b) => b._score - a._score);

  const products = scored.slice(0, 10).map(({ _score: _, ...p }) => p);

  const topTags = Object.entries(weights)
    .filter(([, v]) => v > 0)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3)
    .map(([tag]) => tag);

  return NextResponse.json({ products, topTags, swipeCount });
}
