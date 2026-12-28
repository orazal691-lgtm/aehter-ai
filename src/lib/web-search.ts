export interface SearchCitation {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

export function getSearchProvider(): 'tavily' | 'brave' | 'serper' | null {
  if (process.env.TAVILY_API_KEY) return 'tavily';
  if (process.env.BRAVE_SEARCH_API_KEY) return 'brave';
  if (process.env.SERPER_API_KEY) return 'serper';
  return null;
}

export async function runWebSearch(
  query: string,
  maxResults = 6
): Promise<SearchCitation[]> {
  const provider = getSearchProvider();
  if (!provider) {
    throw new Error(
      'Web search is not configured. Add TAVILY_API_KEY, BRAVE_SEARCH_API_KEY, or SERPER_API_KEY to your server environment variables.'
    );
  }

  if (provider === 'tavily') {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: process.env.TAVILY_API_KEY,
        query,
        search_depth: 'advanced',
        max_results: maxResults,
      }),
    });
    if (!res.ok) {
      throw new Error(`Tavily search error (${res.status})`);
    }
    const data = await res.json();
    return (data.results || []).map(
      (r: { title?: string; url?: string; content?: string }) => ({
        title: r.title || r.url || 'Source',
        url: r.url || '',
        snippet: (r.content || '').slice(0, 420),
        source: safeHostname(r.url || ''),
      })
    );
  }

  if (provider === 'brave') {
    const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(
      query
    )}&count=${maxResults}`;
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'X-Subscription-Token': process.env.BRAVE_SEARCH_API_KEY!,
      },
    });
    if (!res.ok) {
      throw new Error(`Brave Search error (${res.status})`);
    }
    const data = await res.json();
    return (data?.web?.results || []).map(
      (r: { title?: string; url?: string; description?: string }) => ({
        title: r.title || r.url || 'Source',
        url: r.url || '',
        snippet: (r.description || '').slice(0, 420),
        source: safeHostname(r.url || ''),
      })
    );
  }

  // serper
  const res = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-KEY': process.env.SERPER_API_KEY!,
    },
    body: JSON.stringify({ q: query, num: maxResults }),
  });
  if (!res.ok) {
    throw new Error(`Serper search error (${res.status})`);
  }
  const data = await res.json();
  return (data.organic || []).map(
    (r: { title?: string; link?: string; snippet?: string }) => ({
      title: r.title || r.link || 'Source',
      url: r.link || '',
      snippet: (r.snippet || '').slice(0, 420),
      source: safeHostname(r.link || ''),
    })
  );
}

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'web';
  }
}

