import { GoogleGenAI, FunctionDeclaration, Type } from '@google/genai';
import { computeWeightMap } from '@/lib/scoring/preference';
import { discoverProducts, upsertProducts, RawProduct } from '@/lib/tinyfish/ingest';
import { searchWeb } from '@/lib/tinyfish/search';

const TOOLS: FunctionDeclaration[] = [
  {
    name: 'get_preference_vector',
    description: 'Get the current preference weight map for the user.',
    parameters: {
      type: Type.OBJECT,
      properties: { user_id: { type: Type.STRING } },
      required: ['user_id'],
    },
  },
  {
    name: 'search_web',
    description: 'Search the web and get back URLs with titles and snippets. Use this to find clothing collection/category pages that match user preferences.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Search query, e.g. "women\'s graphic tees clothing shop" or "women\'s black jeans under $50"',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'discover_products',
    description: 'Scrape a clothing collection or category page URL and return parsed products. Prefer collection/category page URLs (no .html extension, no numeric product ID) over individual product pages, as they yield many more products.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        collection_url: {
          type: Type.STRING,
          description: 'Full URL of a clothing collection or category page.',
        },
        max_price_cents: { type: Type.NUMBER },
      },
      required: ['collection_url'],
    },
  },
  {
    name: 'top_up_queue',
    description: 'Insert fetched products into the database. Idempotent.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        products: { type: Type.ARRAY, items: { type: Type.OBJECT } },
      },
      required: ['products'],
    },
  },
];

async function executeTool(name: string, args: Record<string, unknown>, userId: string): Promise<unknown> {
  switch (name) {
    case 'get_preference_vector': {
      const { weights } = await computeWeightMap(userId);
      const topLikedTags = Object.entries(weights)
        .filter(([, v]) => v > 0)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 5)
        .map(([t]) => t);
      return { weights, topLikedTags };
    }
    case 'search_web':
      return searchWeb(args.query as string);
    case 'discover_products':
      return discoverProducts(args.collection_url as string, args.max_price_cents as number | undefined);
    case 'top_up_queue':
      return upsertProducts(args.products as RawProduct[]);
    default:
      return { error: `Unknown tool: ${name}` };
  }
}

const SYSTEM_INSTRUCTION = `You are Yoink's product curation agent. Your job is to keep the user's product queue stocked with fresh clothing items.

Workflow (follow in order):
1. Call get_preference_vector to understand what the user likes — note their preferred categories, colors, brands, and price range from the top-liked tags.
2. Build a targeted web search query based on those preferences (e.g. "women's black graphic tees clothing" or "women's denim jeans under $50 shop"). If no preference data exists yet, use a broad query like "women's tops clothing shop".
3. Call search_web with that query to discover clothing retailer pages.
4. From the search results, pick 1–2 collection/category page URLs (prefer URLs that look like category pages — no .html extension, no 8-digit numeric product ID in the path). Avoid individual product pages, cart, checkout, or account URLs.
5. Call discover_products for each chosen collection URL.
6. Call top_up_queue once with all discovered products combined.
7. Stop.`;

export async function runQueueRefreshAgent(userId: string): Promise<void> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.startsWith('TODO')) {
    console.warn('[discovery] GEMINI_API_KEY not configured — skipping queue refresh');
    return;
  }

  const client = new GoogleGenAI({ apiKey });

  const messages: Array<{ role: string; parts: unknown[] }> = [
    { role: 'user', parts: [{ text: `Refresh the product queue for user ${userId}. Add at least 10 new products.` }] },
  ];

  // Hard cap on model turns. Without it a model that keeps calling tools never stops,
  // and every turn costs a Gemini call plus TinyFish scraping.
  const MAX_TURNS = 8;
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const response = await client.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: messages as Parameters<typeof client.models.generateContent>[0]['contents'],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        tools: [{ functionDeclarations: TOOLS }],
      },
    });

    const parts = response.candidates?.[0]?.content?.parts ?? [];
    messages.push({ role: 'model', parts });

    const calls = parts.filter((p: unknown) => (p as Record<string, unknown>).functionCall);
    if (calls.length === 0) break;

    const toolResults = [];
    for (const part of calls) {
      const { name, args } = (part as { functionCall: { name: string; args: Record<string, unknown> } }).functionCall;
      // A failed search or scrape goes back to the model as an error it can work around
      // (try another URL), instead of throwing and ending the whole refresh.
      const result = await executeTool(name, args, userId).catch((err) => ({ error: String(err) }));
      const safeResponse = Array.isArray(result) ? { items: result } : result as Record<string, unknown>;
      toolResults.push({ functionResponse: { name, response: safeResponse } });
    }
    messages.push({ role: 'user', parts: toolResults });
  }

  console.log('[discovery] queue refresh complete');
}
