import type { MediaType } from '@/types/models';

const CINEMETA_BASE_URL = 'https://v3-cinemeta.strem.io';
const IMDB_SUGGESTION_BASE_URL = 'https://v3.sg.media-imdb.com/suggestion/x';
const IMDB_TITLE_BASE_URL = 'https://www.imdb.com/title';
const IMDB_API_BASE_URL = 'https://api.imdbapi.dev/titles';
const DEFAULT_TIMEOUT_MS = 4_000;

export interface FetchImdbRatingOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface ImdbEpisodeRating {
  seasonNumber: number;
  episodeNumber: number;
  rating: number;
}

export interface ImdbMetadata {
  rating: number | null;
  episodes: ImdbEpisodeRating[];
}

const EMPTY_METADATA: ImdbMetadata = { rating: null, episodes: [] };

export function normalizeImdbRating(value: unknown): number | null {
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim()
        ? Number(value.trim())
        : Number.NaN;
  if (!Number.isFinite(parsed)) return null;
  const rounded = Math.round(parsed * 10) / 10;
  return rounded >= 0.1 && rounded <= 10.0 ? rounded : null;
}

function toPositiveInt(value: unknown): number | null {
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim()
        ? Number(value.trim())
        : Number.NaN;
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

export function parseImdbEpisodeRatings(value: unknown): ImdbEpisodeRating[] {
  if (!Array.isArray(value)) return [];
  const ratings = new Map<string, ImdbEpisodeRating>();

  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const record = entry as Record<string, unknown>;
    const seasonNumber = toPositiveInt(record.season);
    const episodeNumber = toPositiveInt(record.episode ?? record.number);
    const rating = normalizeImdbRating(record.rating ?? record.imdbRating);
    if (seasonNumber === null || episodeNumber === null || rating === null) continue;
    ratings.set(`${seasonNumber}:${episodeNumber}`, {
      seasonNumber,
      episodeNumber,
      rating,
    });
  }

  return [...ratings.values()];
}

function parseMeta(data: unknown, mediaType: MediaType): ImdbMetadata | null {
  if (typeof data !== 'object' || data === null) return null;
  const meta = (data as { meta?: unknown }).meta;
  if (typeof meta !== 'object' || meta === null) return null;
  const record = meta as Record<string, unknown>;
  return {
    rating: normalizeImdbRating(record.imdbRating),
    episodes: mediaType === 'series' ? parseImdbEpisodeRatings(record.videos) : [],
  };
}

function isAborted(signal: AbortSignal | undefined): boolean {
  return signal?.aborted === true;
}

async function fetchSuggestionRating(
  imdbId: string,
  fetchImpl: typeof fetch,
  signal: AbortSignal
): Promise<number | null> {
  if (isAborted(signal)) return null;
  try {
    const response = await fetchImpl(`${IMDB_SUGGESTION_BASE_URL}/${imdbId}.json`, { signal });
    if (!response.ok) return null;

    const data = (await response.json()) as { d?: unknown } | null;
    if (!Array.isArray(data?.d)) return null;
    for (const entry of data.d) {
      if (typeof entry !== 'object' || entry === null) continue;
      const record = entry as Record<string, unknown>;
      if (record.id !== imdbId) continue;
      return normalizeImdbRating(record.rating ?? record.r ?? record.imdbRating);
    }
    return null;
  } catch {
    return null;
  }
}

function findJsonLdRating(value: unknown): number | null {
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = findJsonLdRating(entry);
      if (found !== null) return found;
    }
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;

  const record = value as Record<string, unknown>;
  if ('ratingValue' in record) {
    const rating = normalizeImdbRating(record.ratingValue);
    if (rating !== null) return rating;
  }
  if ('aggregateRating' in record) {
    const rating = findJsonLdRating(record.aggregateRating);
    if (rating !== null) return rating;
  }
  for (const nested of Object.values(record)) {
    const found = findJsonLdRating(nested);
    if (found !== null) return found;
  }
  return null;
}

export function parseJsonLdRating(html: string): number | null {
  if (!html) return null;

  const blocks =
    html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) ?? [];
  for (const block of blocks) {
    const json = block
      .replace(/^[\s\S]*?<script[^>]*>/i, '')
      .replace(/<\/script>[\s\S]*$/i, '');
    try {
      const parsed: unknown = JSON.parse(json);
      const rating = findJsonLdRating(parsed);
      if (rating !== null) return rating;
    } catch {
    }
  }

  const match = html.match(/"ratingValue"\s*:\s*"?([0-9]+(?:\.[0-9]+)?)"?/i);
  return match ? normalizeImdbRating(match[1]) : null;
}

async function fetchJsonLdRating(
  imdbId: string,
  fetchImpl: typeof fetch,
  signal: AbortSignal
): Promise<number | null> {
  if (isAborted(signal)) return null;
  try {
    const response = await fetchImpl(`${IMDB_TITLE_BASE_URL}/${imdbId}/`, {
      headers: { Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' },
      signal,
    });
    if (!response.ok) return null;
    return parseJsonLdRating(await response.text());
  } catch {
    return null;
  }
}

export function parseImdbApiDevRating(value: unknown): number | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  const rating = record.rating;

  if (typeof rating === 'number' || typeof rating === 'string') {
    return normalizeImdbRating(rating);
  }
  if (typeof rating === 'object' && rating !== null) {
    const nested = rating as Record<string, unknown>;
    return normalizeImdbRating(nested.aggregateRating ?? nested.value ?? nested.ratingValue);
  }
  return normalizeImdbRating(record.aggregateRating ?? record.imdbRating);
}

async function fetchImdbApiDevRating(
  imdbId: string,
  fetchImpl: typeof fetch,
  signal: AbortSignal
): Promise<number | null> {
  if (isAborted(signal)) return null;
  try {
    const response = await fetchImpl(`${IMDB_API_BASE_URL}/${imdbId}`, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!response.ok) return null;
    return parseImdbApiDevRating(await response.json());
  } catch {
    return null;
  }
}

export async function fetchImdbMetadata(
  imdbId: string | null | undefined,
  mediaType: MediaType,
  options: FetchImdbRatingOptions = {}
): Promise<ImdbMetadata> {
  const id = imdbId?.trim();
  if (!id || !id.startsWith('tt')) return EMPTY_METADATA;

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let episodes: ImdbEpisodeRating[] = [];

  try {
    try {
      const response = await fetchImpl(
        `${CINEMETA_BASE_URL}/meta/${mediaType}/${id}.json`,
        { signal: controller.signal }
      );
      if (response.ok) {
        const meta = parseMeta(await response.json(), mediaType);
        if (meta) {
          episodes = meta.episodes;
          if (meta.rating !== null) return meta;
        }
      }
    } catch {
    }

    const suggestion = await fetchSuggestionRating(id, fetchImpl, controller.signal);
    if (suggestion !== null) return { rating: suggestion, episodes };

    const jsonLd = await fetchJsonLdRating(id, fetchImpl, controller.signal);
    if (jsonLd !== null) return { rating: jsonLd, episodes };

    const apiDev = await fetchImdbApiDevRating(id, fetchImpl, controller.signal);
    return { rating: apiDev, episodes };
  } catch {
    return { rating: null, episodes };
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchImdbRating(
  imdbId: string | null | undefined,
  mediaType: MediaType,
  options: FetchImdbRatingOptions = {}
): Promise<number | null> {
  const metadata = await fetchImdbMetadata(imdbId, mediaType, options);
  return metadata.rating;
}
