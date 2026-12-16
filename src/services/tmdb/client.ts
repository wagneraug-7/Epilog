import type { SqlExecutor } from '@/database/executor';
import { getSetting, SETTINGS_KEYS } from '@/database/repositories/settingsRepository';
import type { GeneratedSeason, WatchProvider, WatchProviders } from '@/types/models';
import { mapWithConcurrency } from '@/utils/concurrency';
import type {
  RawMovieDetails,
  RawMovieSearchResponse,
  RawRecommendationsResponse,
  RawSeasonDetails,
  RawTvDetails,
  RawTvSearchResponse,
  RawWatchProviderEntry,
  RawWatchProviderRegion,
  TmdbMediaDetails,
  TmdbMediaType,
  TmdbSearchFilter,
  TmdbSearchItem,
  TmdbSeasonBundle,
  TmdbSeasonSummary,
  TmdbSeriesBundle,
} from './types';

const TMDB_API_ORIGIN = 'https://api.themoviedb.org';
const DEFAULT_LANGUAGE = 'pt-BR';
const FALLBACK_LANGUAGE = 'en-US';
const REQUEST_TIMEOUT_MS = 20_000;

export type TmdbConnectionMode = 'direct' | 'proxy' | 'none';

export type TmdbErrorKind =
  | 'no-key'
  | 'network'
  | 'invalid-key'
  | 'rate-limit'
  | 'not-found'
  | 'http'
  | 'parse';

export class TmdbError extends Error {
  constructor(
    message: string,
    public readonly kind: TmdbErrorKind,
    public readonly status?: number
  ) {
    super(message);
    this.name = 'TmdbError';
  }
}

export function describeTmdbError(error: unknown): string {
  if (!(error instanceof TmdbError)) {
    return 'Não foi possível consultar o TMDB. Tente novamente.';
  }
  switch (error.kind) {
    case 'no-key':
      return 'A conexão com o TMDB não está disponível. Você ainda pode cadastrar títulos manualmente.';
    case 'invalid-key':
      return 'A chave do TMDB foi recusada. Verifique a chave própria nas configurações ou o proxy configurado no build.';
    case 'rate-limit':
      return 'Muitas consultas ao TMDB em pouco tempo. Aguarde alguns instantes e tente novamente.';
    case 'network':
      return 'Sem conexão com o TMDB. Verifique sua internet ou cadastre o título manualmente.';
    case 'not-found':
      return 'Este título não foi encontrado no TMDB.';
    case 'parse':
      return 'O TMDB retornou uma resposta inesperada. Tente novamente mais tarde.';
    case 'http':
    default:
      return error.status
        ? `O TMDB retornou um erro (HTTP ${error.status}). Tente novamente.`
        : 'O TMDB retornou um erro. Tente novamente.';
  }
}

export interface TmdbClientOptions {
  fetchImpl?: typeof fetch;
  envApiKey?: string | null;
  proxyUrl?: string | null;
}

export interface TmdbClient {
  connectionMode(): Promise<TmdbConnectionMode>;
  hasTmdbAccess(): Promise<boolean>;
  testConnection(): Promise<void>;
  search(query: string, filter: TmdbSearchFilter): Promise<TmdbSearchItem[]>;
  getRecommendations(tmdbId: number, mediaType: TmdbMediaType): Promise<TmdbSearchItem[]>;
  getMovieDetails(tmdbId: number): Promise<TmdbMediaDetails>;
  getSeriesDetails(tmdbId: number): Promise<TmdbMediaDetails>;
  getSeriesBundle(tmdbId: number): Promise<TmdbSeriesBundle>;
  getTmdbSeasonDetails(tvId: number, seasonNumber: number): Promise<TmdbSeasonBundle>;
}

function normalizeProxyUrl(value: string | null | undefined): string {
  const trimmed = value?.trim().replace(/\/+$/, '') ?? '';
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? trimmed : '';
  } catch {
    return '';
  }
}

function parseYear(value: string | null | undefined): number | null {
  if (!value) return null;
  const year = Number(value.slice(0, 4));
  return Number.isFinite(year) && year > 0 ? year : null;
}

function cleanText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function mapProviderList(value: RawWatchProviderEntry[] | undefined): WatchProvider[] {
  if (!Array.isArray(value)) return [];
  const providers = new Map<number, WatchProvider>();
  for (const entry of value) {
    if (!entry || typeof entry.provider_id !== 'number') continue;
    const providerName = cleanText(entry.provider_name);
    if (!providerName) continue;
    providers.set(entry.provider_id, {
      providerId: entry.provider_id,
      providerName,
      logoPath: cleanText(entry.logo_path),
    });
  }
  return [...providers.values()];
}

function mapWatchProviders(
  raw: RawMovieDetails | RawTvDetails,
  fallback?: RawMovieDetails | RawTvDetails
): WatchProviders | null {
  const region: RawWatchProviderRegion | undefined =
    raw['watch/providers']?.results?.BR ??
    fallback?.['watch/providers']?.results?.BR;
  if (!region) return null;
  return {
    region: 'BR',
    link: cleanText(region.link),
    flatrate: mapProviderList(region.flatrate),
    rent: mapProviderList(region.rent),
    buy: mapProviderList(region.buy),
  };
}

function mapMovieDetails(raw: RawMovieDetails, fallback?: RawMovieDetails): TmdbMediaDetails {
  const source = fallback ?? raw;
  return {
    tmdbId: raw.id,
    mediaType: 'movie',
    title: cleanText(raw.title) ?? cleanText(source.title) ?? cleanText(raw.original_title) ?? 'Sem título',
    originalTitle: cleanText(raw.original_title) ?? cleanText(source.original_title),
    overview: cleanText(raw.overview) ?? cleanText(source.overview),
    posterPath: raw.poster_path ?? source.poster_path ?? null,
    releaseYear: parseYear(raw.release_date) ?? parseYear(source.release_date),
    genres: (raw.genres ?? source.genres ?? []).map((genre) => genre.name),
    runtime: raw.runtime ?? source.runtime ?? null,
    productionStatus: cleanText(raw.status) ?? cleanText(source.status),
    totalSeasons: null,
    imdbId:
      cleanText(raw.external_ids?.imdb_id) ?? cleanText(source.external_ids?.imdb_id),
    watchProviders: mapWatchProviders(raw, source),
  };
}

function mapTvDetails(raw: RawTvDetails, fallback?: RawTvDetails): TmdbMediaDetails {
  const source = fallback ?? raw;
  const runtime =
    raw.episode_run_time?.find((value) => value > 0) ??
    source.episode_run_time?.find((value) => value > 0) ??
    raw.runtime ??
    source.runtime ??
    null;

  return {
    tmdbId: raw.id,
    mediaType: 'series',
    title: cleanText(raw.name) ?? cleanText(source.name) ?? cleanText(raw.original_name) ?? 'Sem título',
    originalTitle: cleanText(raw.original_name) ?? cleanText(source.original_name),
    overview: cleanText(raw.overview) ?? cleanText(source.overview),
    posterPath: raw.poster_path ?? source.poster_path ?? null,
    releaseYear: parseYear(raw.first_air_date) ?? parseYear(source.first_air_date),
    genres: (raw.genres ?? source.genres ?? []).map((genre) => genre.name),
    runtime,
    productionStatus: cleanText(raw.status) ?? cleanText(source.status),
    totalSeasons: raw.number_of_seasons ?? source.number_of_seasons ?? null,
    imdbId:
      cleanText(raw.external_ids?.imdb_id) ?? cleanText(source.external_ids?.imdb_id),
    watchProviders: mapWatchProviders(raw, source),
  };
}

export function createTmdbClient(
  db: SqlExecutor,
  options: TmdbClientOptions = {}
): TmdbClient {
  const fetchImpl = options.fetchImpl ?? fetch;
  const rawApiKey =
    options.envApiKey !== undefined
      ? options.envApiKey
      : process.env.EXPO_PUBLIC_TMDB_API_KEY ?? '';
  const rawProxyUrl =
    options.proxyUrl !== undefined
      ? options.proxyUrl
      : process.env.EXPO_PUBLIC_TMDB_PROXY_URL ?? '';
  const envApiKey = (rawApiKey ?? '').trim();
  const proxyUrl = normalizeProxyUrl(rawProxyUrl);

  type ResolvedConnection =
    | { mode: 'direct'; apiKey: string }
    | { mode: 'proxy'; baseUrl: string };

  async function connectionMode(): Promise<TmdbConnectionMode> {
    const stored = await getSetting(db, SETTINGS_KEYS.tmdbApiKey);
    if ((stored ?? envApiKey).trim()) return 'direct';
    return proxyUrl ? 'proxy' : 'none';
  }

  async function resolveConnection(): Promise<ResolvedConnection> {
    const stored = await getSetting(db, SETTINGS_KEYS.tmdbApiKey);
    const key = (stored ?? envApiKey).trim();
    if (key) return { mode: 'direct', apiKey: key };
    if (proxyUrl) return { mode: 'proxy', baseUrl: proxyUrl };
    throw new TmdbError('Nenhuma conexão com o TMDB configurada.', 'no-key');
  }

  async function request<T>(
    path: string,
    params: Record<string, string | number | undefined> = {},
    language: string = DEFAULT_LANGUAGE
  ): Promise<T> {
    const connection = await resolveConnection();
    const baseUrl = connection.mode === 'direct' ? TMDB_API_ORIGIN : connection.baseUrl;
    const url = new URL(`${baseUrl}/3${path}`);
    if (connection.mode === 'direct') {
      url.searchParams.set('api_key', connection.apiKey);
    }
    url.searchParams.set('language', language);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetchImpl(url.toString(), {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
    } catch (error) {
      const aborted = error instanceof Error && error.name === 'AbortError';
      throw new TmdbError(
        aborted
          ? 'A consulta ao TMDB demorou demais.'
          : 'Falha de conexão com o TMDB.',
        'network'
      );
    } finally {
      clearTimeout(timeout);
    }

    if (response.status === 401) {
      throw new TmdbError('Chave do TMDB inválida.', 'invalid-key', 401);
    }
    if (response.status === 404) {
      throw new TmdbError('Recurso não encontrado no TMDB.', 'not-found', 404);
    }
    if (response.status === 429) {
      throw new TmdbError('Limite de requisições do TMDB atingido.', 'rate-limit', 429);
    }
    if (!response.ok) {
      throw new TmdbError(
        `O TMDB retornou HTTP ${response.status}.`,
        'http',
        response.status
      );
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new TmdbError('Resposta inválida do TMDB.', 'parse');
    }
  }

  async function requestPair<T extends RawMovieDetails | RawTvDetails>(
    path: string
  ): Promise<{ primary: T; fallback: T | null }> {
    const params = { append_to_response: 'external_ids,watch/providers' };
    const primary = await request<T>(path, params);
    const missingOverview = !cleanText(primary.overview);
    const missingTitle = !cleanText(
      (primary as RawMovieDetails).title ?? (primary as RawTvDetails).name ?? null
    );
    if (!missingOverview && !missingTitle) return { primary, fallback: null };
    try {
      const fallback = await request<T>(path, params, FALLBACK_LANGUAGE);
      return { primary, fallback };
    } catch {
      return { primary, fallback: null };
    }
  }

  async function search(
    query: string,
    filter: TmdbSearchFilter
  ): Promise<TmdbSearchItem[]> {
    const term = query.trim();
    if (!term) return [];

    const results: TmdbSearchItem[] = [];

    if (filter === 'all' || filter === 'movie') {
      const response = await request<RawMovieSearchResponse>('/search/movie', {
        query: term,
        include_adult: 'false',
        page: 1,
      });
      for (const raw of response.results ?? []) {
        const title = cleanText(raw.title) ?? cleanText(raw.original_title);
        if (!title) continue;
        results.push({
          tmdbId: raw.id,
          mediaType: 'movie',
          title,
          originalTitle: cleanText(raw.original_title),
          overview: cleanText(raw.overview),
          posterPath: raw.poster_path ?? null,
          releaseYear: parseYear(raw.release_date),
          popularity: raw.popularity ?? 0,
        });
      }
    }

    if (filter === 'all' || filter === 'series') {
      const response = await request<RawTvSearchResponse>('/search/tv', {
        query: term,
        include_adult: 'false',
        page: 1,
      });
      for (const raw of response.results ?? []) {
        const title = cleanText(raw.name) ?? cleanText(raw.original_name);
        if (!title) continue;
        results.push({
          tmdbId: raw.id,
          mediaType: 'series',
          title,
          originalTitle: cleanText(raw.original_name),
          overview: cleanText(raw.overview),
          posterPath: raw.poster_path ?? null,
          releaseYear: parseYear(raw.first_air_date),
          popularity: raw.popularity ?? 0,
        });
      }
    }

    return results.sort((a, b) => b.popularity - a.popularity);
  }

  async function getMovieDetails(tmdbId: number): Promise<TmdbMediaDetails> {
    const { primary, fallback } = await requestPair<RawMovieDetails>(`/movie/${tmdbId}`);
    return mapMovieDetails(primary, fallback ?? undefined);
  }

  async function getRecommendations(
    tmdbId: number,
    mediaType: TmdbMediaType
  ): Promise<TmdbSearchItem[]> {
    const path =
      mediaType === 'movie'
        ? `/movie/${tmdbId}/recommendations`
        : `/tv/${tmdbId}/recommendations`;
    const response = await request<RawRecommendationsResponse>(path, {});
    const results: TmdbSearchItem[] = [];

    for (const raw of response.results ?? []) {
      const title = cleanText(raw.title ?? raw.name) ?? cleanText(raw.original_title ?? raw.original_name);
      if (!title) continue;
      results.push({
        tmdbId: raw.id,
        mediaType,
        title,
        originalTitle: cleanText(raw.original_title ?? raw.original_name),
        overview: cleanText(raw.overview),
        posterPath: raw.poster_path ?? null,
        releaseYear: parseYear(raw.release_date ?? raw.first_air_date),
        popularity: raw.popularity ?? 0,
      });
    }

    return results;
  }

  async function getSeriesDetails(tmdbId: number): Promise<TmdbMediaDetails> {
    const { primary, fallback } = await requestPair<RawTvDetails>(`/tv/${tmdbId}`);
    return mapTvDetails(primary, fallback ?? undefined);
  }

  async function loadSeasonBundle(
    tmdbId: number,
    seasonNumber: number
  ): Promise<TmdbSeasonBundle> {
    const raw = await request<RawSeasonDetails>(`/tv/${tmdbId}/season/${seasonNumber}`);
    let overview = cleanText(raw.overview);
    if (!overview) {
      try {
        const fallback = await request<RawSeasonDetails>(
          `/tv/${tmdbId}/season/${seasonNumber}`,
          {},
          FALLBACK_LANGUAGE
        );
        overview = cleanText(fallback.overview);
      } catch {
      }
    }
    return {
      seasonNumber: raw.season_number ?? seasonNumber,
      tmdbId: raw.id ?? null,
      name: cleanText(raw.name) ?? `Temporada ${seasonNumber}`,
      overview,
      airDate: cleanText(raw.air_date),
      posterPath: raw.poster_path ?? null,
      episodes: (raw.episodes ?? []).map((episode) => ({
        episodeNumber: episode.episode_number,
        tmdbId: episode.id ?? null,
        name: cleanText(episode.name),
        overview: cleanText(episode.overview),
        airDate: cleanText(episode.air_date),
        runtime: episode.runtime ?? null,
        stillPath: episode.still_path ?? null,
      })),
    };
  }

  const seasonCache = new Map<string, Promise<TmdbSeasonBundle>>();

  async function getTmdbSeasonDetails(
    tvId: number,
    seasonNumber: number
  ): Promise<TmdbSeasonBundle> {
    const key = `${tvId}:${seasonNumber}`;
    const cached = seasonCache.get(key);
    if (cached) return cached;

    const pending = loadSeasonBundle(tvId, seasonNumber);
    seasonCache.set(key, pending);
    try {
      return await pending;
    } catch (error) {
      seasonCache.delete(key);
      throw error;
    }
  }

  async function getSeriesBundle(tmdbId: number): Promise<TmdbSeriesBundle> {
    const { primary, fallback } = await requestPair<RawTvDetails>(`/tv/${tmdbId}`);
    const media = mapTvDetails(primary, fallback ?? undefined);
    const warnings: string[] = [];

    const detailsForSeasons = (primary.seasons?.length ?? 0) > 0 ? primary : (fallback ?? primary);

    const seasonSummaries: TmdbSeasonSummary[] = (detailsForSeasons.seasons ?? [])
      .filter((season) => season.season_number >= 0)
      .sort((a, b) => a.season_number - b.season_number)
      .map((season) => ({
        seasonNumber: season.season_number,
        tmdbId: season.id ?? null,
        name: cleanText(season.name),
        episodeCount: season.episode_count ?? 0,
        airDate: cleanText(season.air_date),
        posterPath: season.poster_path ?? null,
      }));

    const seasonSummariesToLoad = seasonSummaries.filter(
      (season) => season.episodeCount > 0
    );

    const seasons = await mapWithConcurrency(seasonSummariesToLoad, 4, async (summary) => {
      try {
        return await getTmdbSeasonDetails(tmdbId, summary.seasonNumber);
      } catch (error) {
        if (error instanceof TmdbError && error.kind === 'invalid-key') throw error;
        warnings.push(
          `A temporada ${summary.seasonNumber} não pôde ser carregada agora.`
        );
        return null;
      }
    });

    const validSeasons = seasons.filter(
      (season): season is TmdbSeasonBundle => season !== null
    );

    return { media, seasons: validSeasons, seasonSummaries, warnings };
  }

  async function testConnection(): Promise<void> {
    await request<{ results?: unknown }>('/trending/all/day', {});
  }

  return {
    connectionMode,
    hasTmdbAccess: async () => (await connectionMode()) !== 'none',
    testConnection,
    search,
    getRecommendations,
    getMovieDetails,
    getSeriesDetails,
    getSeriesBundle,
    getTmdbSeasonDetails,
  };
}

export function toGeneratedSeasons(bundle: TmdbSeriesBundle): GeneratedSeason[] {
  return bundle.seasons.map((season) => ({
    seasonNumber: season.seasonNumber,
    tmdbId: season.tmdbId,
    name: season.name,
    overview: season.overview,
    airDate: season.airDate,
    posterPath: season.posterPath,
    episodes: season.episodes.map((episode) => ({
      episodeNumber: episode.episodeNumber,
      tmdbId: episode.tmdbId,
      name: episode.name,
      overview: episode.overview,
      airDate: episode.airDate,
      runtime: episode.runtime,
      stillPath: episode.stillPath,
    })),
  }));
}

export function tmdbTypeToMediaType(type: TmdbMediaType): 'movie' | 'series' {
  return type;
}
