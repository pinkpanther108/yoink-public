import { db } from '@/lib/db/client';

const TINYFISH_FETCH_API = 'https://api.fetch.tinyfish.ai';

export interface RawProduct {
  title: string;
  price: number; // cents
  image_url: string;
  product_url: string;
  attributes: Record<string, string>;
}

interface TinyfishResult {
  url: string;
  title?: string;
  text?: string;
  links?: string[];
  image_links?: string[];
}

interface TinyfishResponse {
  results: TinyfishResult[];
  errors: Array<{ url: string; error: string }>;
}

async function fetchContent(
  urls: string[],
  opts: { links?: boolean; image_links?: boolean } = {}
): Promise<{ results: TinyfishResult[]; errors: Array<{ url: string; error: string }> }> {
  const apiKey = process.env.TINYFISH_API_KEY;
  if (!apiKey || apiKey.startsWith('TODO')) {
    throw new Error('TINYFISH_API_KEY not configured');
  }

  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(TINYFISH_FETCH_API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey,
      },
      body: JSON.stringify({
        urls,
        format: 'markdown',
        links: opts.links ?? false,
        image_links: opts.image_links ?? false,
      }),
    });

    if (res.status === 429 && attempt < 3) {
      await new Promise(r => setTimeout(r, 1000 * Math.pow(2, attempt)));
      continue;
    }
    if (!res.ok) {
      throw new Error(`TinyFish HTTP ${res.status}: ${res.statusText}`);
    }
    return res.json() as Promise<TinyfishResponse>;
  }

  throw new Error('TinyFish fetch failed after retries');
}

// Generic product URL heuristic that works across clothing retailers:
// - Demandware/Salesforce (Aeropostale, Gap, etc.): /{slug}/{numeric-id}.html
// - Shopify: /products/{slug}
// - Common pattern: /p/{slug}
const PRODUCT_URL_RE = /\/products\/[^/]+|\/p\/[^/]+|\d{7,}\.html$/;

export async function discoverProductUrls(collectionUrls: string[]): Promise<string[]> {
  const { results } = await fetchContent(collectionUrls, { links: true });

  const seen = new Set<string>();
  for (const result of results) {
    let baseDomain: string;
    try { baseDomain = new URL(result.url).hostname; } catch { continue; }

    for (const link of result.links ?? []) {
      let url: URL;
      try { url = new URL(link.trim()); } catch { continue; }

      if (url.hostname !== baseDomain) continue;
      if (!PRODUCT_URL_RE.test(url.pathname)) continue;

      // Strip query params — same product, different color/size params = same page
      const normalized = url.origin + url.pathname;
      seen.add(normalized);
    }
  }

  return Array.from(seen).slice(0, 15);
}

// UI images: nav icons, menu banners, placeholders, social icons, SVGs, PNGs
const UI_IMAGE_RE = /placeholder|newnavigation|menu.banner|menu_banner|social_media|footer|icon|search\.|\.svg|\.png/i;

function pickProductImage(imageLinks: string[]): string {
  const candidates = imageLinks
    .map(img => img.trim())
    .filter(img => !UI_IMAGE_RE.test(img) && /\.(jpe?g|webp)/i.test(img));

  // Prefer _main images (Aeropostale, Shopify, many retailers)
  const mainImages = candidates.filter(img => /_main\./i.test(img));
  const pool = mainImages.length ? mainImages : candidates;

  // Pick highest resolution — sort by sw= or width= query param descending
  pool.sort((a, b) => {
    const swA = parseInt(a.match(/(?:sw|width|w)=(\d+)/i)?.[1] ?? '0', 10);
    const swB = parseInt(b.match(/(?:sw|width|w)=(\d+)/i)?.[1] ?? '0', 10);
    return swB - swA;
  });

  return pool[0] ?? imageLinks[0] ?? '';
}

export function parseProductPage(
  markdown: string,
  url: string,
  imageLinks: string[],
  pageTitle?: string
): RawProduct | null {
  // TinyFish metadata title is cleaner than parsing H1 from markdown
  const title = pageTitle?.trim() || markdown.match(/^#\s+(.+)$/m)?.[1]?.trim();
  if (!title) return null;

  // Strip "Comp. Value: $X.XX" lines before matching price to avoid grabbing compare-at price
  const priceText = markdown.replace(/Comp\.\s*Value[^$\n]*\$[\d.,]+/gi, '');
  const priceMatch = priceText.match(/\$(\d+(?:\.\d{2})?)/);
  if (!priceMatch) return null;

  const price = Math.round(parseFloat(priceMatch[1]) * 100);
  const image_url = pickProductImage(imageLinks);

  return {
    title,
    price,
    image_url,
    product_url: url,
    attributes: deriveAttributes(title, markdown, price, url),
  };
}

function detectCategory(text: string): string {
  if (/shirt|tee|top|blouse|hoodie|jacket|coat/.test(text)) return 'tops';
  if (/pant|jean|trouser|short|skirt|legging/.test(text)) return 'bottoms';
  if (/shoe|sneaker|boot|sandal|heel/.test(text)) return 'shoes';
  return 'accessories';
}

function detectBrand(url: string): string {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, '');
    const domain = hostname.split('.')[0];
    return domain.charAt(0).toUpperCase() + domain.slice(1);
  } catch {
    return 'unknown';
  }
}

function detectColor(text: string): string {
  const colors = [
    'black', 'white', 'blue', 'red', 'green', 'grey', 'gray',
    'brown', 'pink', 'yellow', 'orange', 'purple', 'navy', 'beige',
  ];
  return colors.find(c => text.includes(c)) ?? 'unknown';
}

function priceBucket(cents: number): string {
  if (cents < 2000) return '0-20';
  if (cents < 5000) return '20-50';
  if (cents < 10000) return '50-100';
  return '100+';
}

export function deriveAttributes(
  title: string,
  markdown: string,
  price: number,
  url: string,
): Record<string, string> {
  const text = (title + ' ' + markdown).toLowerCase();
  return {
    category: detectCategory(text),
    brand: detectBrand(url),
    price_bucket: priceBucket(price),
    color: detectColor(text),
  };
}

export async function upsertProducts(
  products: RawProduct[]
): Promise<{ inserted: number; skipped: number }> {
  let inserted = 0;
  for (const p of products) {
    const { rows } = await db.query<{ is_insert: boolean }>(
      `INSERT INTO products (title, price, image_url, product_url, attributes)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       ON CONFLICT (product_url) DO UPDATE
         SET title       = EXCLUDED.title,
             price       = EXCLUDED.price,
             image_url   = EXCLUDED.image_url,
             attributes  = EXCLUDED.attributes,
             ingested_at = now()
       RETURNING (xmax = 0) AS is_insert`,
      [p.title, p.price, p.image_url, p.product_url, JSON.stringify(p.attributes)]
    );
    if (rows[0]?.is_insert) inserted++;
  }
  return { inserted, skipped: products.length - inserted };
}

// Called by the Gemini discovery agent tool 'discover_products'
export async function discoverProducts(
  collectionUrl: string,
  maxPriceCents?: number
): Promise<{ products: RawProduct[]; count: number }> {
  const productUrls = await discoverProductUrls([collectionUrl]);
  const products: RawProduct[] = [];

  for (let i = 0; i < productUrls.length; i += 10) {
    const { results } = await fetchContent(productUrls.slice(i, i + 10), { image_links: true });
    for (const result of results) {
      if (!result.text) continue;
      const product = parseProductPage(result.text, result.url, result.image_links ?? [], result.title);
      if (!product) continue;
      if (maxPriceCents !== undefined && product.price > maxPriceCents) continue;
      products.push(product);
    }
  }

  return { products, count: products.length };
}

// Used by POST /api/agent/ingest
export async function ingestFromCollections(
  collectionUrls: string[]
): Promise<{ products: RawProduct[]; fetchErrors: string[] }> {
  const productUrls = await discoverProductUrls(collectionUrls);
  const products: RawProduct[] = [];
  const fetchErrors: string[] = [];

  for (let i = 0; i < productUrls.length; i += 10) {
    try {
      const { results, errors } = await fetchContent(productUrls.slice(i, i + 10), { image_links: true });
      for (const e of errors) fetchErrors.push(`${e.url}: ${e.error}`);
      for (const result of results) {
        if (!result.text) continue;
        const product = parseProductPage(result.text, result.url, result.image_links ?? [], result.title);
        if (product) products.push(product);
      }
    } catch (err) {
      fetchErrors.push(String(err));
    }
  }

  return { products, fetchErrors };
}
