import { NextResponse } from 'next/server';
import { ingestFromCollections, upsertProducts } from '@/lib/tinyfish/ingest';

export async function POST(request: Request) {
  // Dev-only endpoint that spends TinyFish credits and writes to the database.
  // Require a shared secret so it can't be called by anyone who finds the URL.
  const secret = process.env.INGEST_SECRET;
  if (!secret || request.headers.get('x-ingest-secret') !== secret) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
  if (!process.env.TINYFISH_API_KEY || process.env.TINYFISH_API_KEY.startsWith('TODO')) {
    return NextResponse.json({ error: 'TINYFISH_API_KEY not configured' }, { status: 400 });
  }

  const body = await request.json().catch(() => ({})) as { urls?: string[] };

  // Fall back to COLLECTION_URLS env var if no URLs provided in body
  let urls = body.urls?.filter(Boolean) ?? [];
  if (!urls.length) {
    const configured = process.env.COLLECTION_URLS;
    if (!configured || configured.includes('TODO')) {
      return NextResponse.json(
        { error: 'Provide urls in request body or set COLLECTION_URLS env var' },
        { status: 400 }
      );
    }
    urls = configured.split(',').map(u => u.trim()).filter(Boolean);
  }

  try {
    const { products, fetchErrors } = await ingestFromCollections(urls);
    const { inserted, skipped } = await upsertProducts(products);
    return NextResponse.json({ inserted, skipped, total: products.length, errors: fetchErrors });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
