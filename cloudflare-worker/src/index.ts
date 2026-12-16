interface Env {
  TMDB_API_KEY: string;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

interface WorkerCacheStorage extends CacheStorage {
  default: Cache;
}

const TMDB_ORIGIN = 'https://api.themoviedb.org';
const CACHE_SECONDS = 43200;
const ALLOWED_EXACT_PATHS = ['/3/search/movie', '/3/search/tv'];
const ALLOWED_PATH_PREFIXES = ['/3/movie/', '/3/tv/', '/3/trending/', '/3/discover/'];

function corsHeaders(): Headers {
  const headers = new Headers();
  headers.set('Access-Control-Allow-Origin', '*');
  headers.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Accept, Content-Type');
  headers.set('Access-Control-Max-Age', '86400');
  return headers;
}

function errorResponse(status: number, message: string): Response {
  const headers = corsHeaders();
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify({ error: message }), { status, headers });
}

function isAllowedPath(pathname: string): boolean {
  if (ALLOWED_EXACT_PATHS.includes(pathname)) return true;
  return ALLOWED_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function withCors(source: Headers): Headers {
  const headers = new Headers(source);
  for (const [name, value] of corsHeaders()) {
    headers.set(name, value);
  }
  return headers;
}

export default {
  async fetch(request: Request, env: Env, context: ExecutionContext): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (request.method !== 'GET') {
      return errorResponse(405, 'Método não permitido.');
    }

    const incoming = new URL(request.url);
    if (!isAllowedPath(incoming.pathname)) {
      return errorResponse(403, 'Rota não permitida.');
    }

    if (!env.TMDB_API_KEY) {
      return errorResponse(500, 'Chave do TMDB não configurada no proxy.');
    }

    const upstream = new URL(`${TMDB_ORIGIN}${incoming.pathname}`);
    for (const [name, value] of incoming.searchParams) {
      if (name !== 'api_key') upstream.searchParams.append(name, value);
    }
    upstream.searchParams.set('api_key', env.TMDB_API_KEY);

    const cacheUrl = new URL(request.url);
    cacheUrl.searchParams.delete('api_key');
    const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });
    const cache = (caches as unknown as WorkerCacheStorage).default;
    const cached = await cache.match(cacheKey);
    if (cached) {
      return new Response(cached.body, {
        status: cached.status,
        statusText: cached.statusText,
        headers: withCors(cached.headers),
      });
    }

    const upstreamResponse = await fetch(upstream.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    const headers = withCors(upstreamResponse.headers);
    headers.set('Cache-Control', `public, max-age=${CACHE_SECONDS}`);

    const response = new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers,
    });

    if (upstreamResponse.ok) {
      context.waitUntil(cache.put(cacheKey, response.clone()));
    }

    return response;
  },
};
