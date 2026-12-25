const TINYFISH_SEARCH_API = 'https://api.search.tinyfish.ai';

export interface SearchResult {
  position: number;
  site_name: string;
  title: string;
  snippet: string;
  url: string;
}

export async function searchWeb(query: string, location = 'US', language = 'en'): Promise<SearchResult[]> {
  const apiKey = process.env.TINYFISH_API_KEY;
  if (!apiKey || apiKey.startsWith('TODO')) {
    throw new Error('TINYFISH_API_KEY not configured');
  }

  const url = new URL(TINYFISH_SEARCH_API);
  url.searchParams.set('query', query);
  url.searchParams.set('location', location);
  url.searchParams.set('language', language);

  const res = await fetch(url.toString(), {
    headers: { 'X-API-Key': apiKey },
  });

  if (!res.ok) {
    throw new Error(`TinyFish Search HTTP ${res.status}: ${res.statusText}`);
  }

  const data = await res.json() as { results: SearchResult[] };
  return data.results;
}
