import type {
  Episode,
  LibraryStatus,
  MediaItem,
  MediaItemWithProgress,
  MediaType,
  Season,
  SeasonWithProgress,
  WatchHistoryEntry,
  WatchProvider,
  WatchProviders,
} from '@/types/models';

export interface MediaRow {
  id: number;
  tmdb_id: number | null;
  media_type: string;
  title: string;
  original_title: string | null;
  overview: string | null;
  poster_path: string | null;
  release_year: number | null;
  genres: string;
  runtime: number | null;
  status: string;
  production_status: string | null;
  total_seasons: number | null;
  is_manual: number;
  date_added: string;
  completed_at: string | null;
  last_activity_at: string;
  last_watched_at: string | null;
  metadata_updated_at: string | null;
  created_at: string;
  updated_at: string;
  user_rating: number | null;
  notes: string | null;
  imdb_id: string | null;
  imdb_rating: number | null;
  watch_providers_json: string | null;
  rewatch_count: number;
}

export interface MediaProgressRow extends MediaRow {
  episode_count: number | null;
  watched_episode_count: number | null;
  episode_average_rating: number | null;
  rated_episode_count: number | null;
}

export interface SeasonRow {
  id: number;
  media_item_id: number;
  season_number: number;
  tmdb_id: number | null;
  name: string | null;
  overview: string | null;
  air_date: string | null;
  poster_path: string | null;
  total_episodes: number;
}

export interface SeasonProgressRow extends SeasonRow {
  episode_count: number | null;
  watched_episode_count: number | null;
}

export interface EpisodeRow {
  id: number;
  season_id: number;
  season_number: number;
  episode_number: number;
  tmdb_id: number | null;
  name: string | null;
  overview: string | null;
  air_date: string | null;
  runtime: number | null;
  still_path: string | null;
  watched: number;
  watched_at: string | null;
  user_rating: number | null;
  notes: string | null;
  imdb_rating: number | null;
}

export interface WatchHistoryRow {
  id: number;
  media_item_id: number;
  episode_id: number | null;
  watched_at: string;
  created_at: string;
}

export interface ExternalRecommendationCacheRow {
  id: number;
  media_type: 'movie' | 'tv';
  source_title: string;
  payload_json: string;
  updated_at: string;
}

function parseProviderList(value: unknown): WatchProvider[] {
  if (!Array.isArray(value)) return [];
  const providers: WatchProvider[] = [];
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const record = entry as Record<string, unknown>;
    if (
      typeof record.providerId !== 'number' ||
      typeof record.providerName !== 'string'
    ) {
      continue;
    }
    providers.push({
      providerId: record.providerId,
      providerName: record.providerName,
      logoPath: typeof record.logoPath === 'string' ? record.logoPath : null,
    });
  }
  return providers;
}

export function parseWatchProviders(
  raw: string | null | undefined
): WatchProviders | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (record.region !== 'BR') return null;
    return {
      region: 'BR',
      link: typeof record.link === 'string' ? record.link : null,
      flatrate: parseProviderList(record.flatrate),
      rent: parseProviderList(record.rent),
      buy: parseProviderList(record.buy),
    };
  } catch {
    return null;
  }
}

export function parseGenres(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is string => typeof value === 'string');
  } catch {
    return [];
  }
}

export function toMediaType(value: string): MediaType {
  return value === 'series' ? 'series' : 'movie';
}

export function toLibraryStatus(value: string): LibraryStatus {
  switch (value) {
    case 'WATCHING':
    case 'COMPLETED':
    case 'PAUSED':
    case 'DROPPED':
    case 'REWATCHING':
      return value;
    case 'PLANNED':
    default:
      return 'PLANNED';
  }
}

export function mapMediaRow(row: MediaRow): MediaItem {
  return {
    id: row.id,
    tmdbId: row.tmdb_id,
    mediaType: toMediaType(row.media_type),
    title: row.title,
    originalTitle: row.original_title,
    overview: row.overview,
    posterPath: row.poster_path,
    releaseYear: row.release_year,
    genres: parseGenres(row.genres),
    runtime: row.runtime,
    status: toLibraryStatus(row.status),
    productionStatus: row.production_status,
    totalSeasons: row.total_seasons,
    isManual: row.is_manual === 1,
    dateAdded: row.date_added,
    completedAt: row.completed_at,
    lastActivityAt: row.last_activity_at,
    lastWatchedAt: row.last_watched_at,
    metadataUpdatedAt: row.metadata_updated_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    userRating: row.user_rating,
    notes: row.notes,
    imdbId: row.imdb_id,
    imdbRating: row.imdb_rating,
    watchProviders: parseWatchProviders(row.watch_providers_json),
    rewatchCount: row.rewatch_count ?? 0,
  };
}

export function mapMediaWithProgressRow(row: MediaProgressRow): MediaItemWithProgress {
  return {
    ...mapMediaRow(row),
    episodeCount: row.episode_count ?? 0,
    watchedEpisodeCount: row.watched_episode_count ?? 0,
    episodeAverageRating: row.episode_average_rating,
    ratedEpisodeCount: row.rated_episode_count ?? 0,
  };
}

export function mapSeasonRow(row: SeasonRow): Season {
  return {
    id: row.id,
    mediaItemId: row.media_item_id,
    seasonNumber: row.season_number,
    tmdbId: row.tmdb_id,
    name: row.name,
    overview: row.overview,
    airDate: row.air_date,
    posterPath: row.poster_path,
    totalEpisodes: row.total_episodes,
  };
}

export function mapSeasonWithProgressRow(row: SeasonProgressRow): SeasonWithProgress {
  return {
    ...mapSeasonRow(row),
    episodeCount: row.episode_count ?? 0,
    watchedEpisodeCount: row.watched_episode_count ?? 0,
  };
}

export function mapEpisodeRow(row: EpisodeRow): Episode {
  return {
    id: row.id,
    seasonId: row.season_id,
    seasonNumber: row.season_number,
    episodeNumber: row.episode_number,
    tmdbId: row.tmdb_id,
    name: row.name,
    overview: row.overview,
    airDate: row.air_date,
    runtime: row.runtime,
    stillPath: row.still_path,
    watched: row.watched === 1,
    watchedAt: row.watched_at,
    userRating: row.user_rating,
    notes: row.notes,
    imdbRating: row.imdb_rating,
  };
}

export function mapWatchHistoryRow(row: WatchHistoryRow): WatchHistoryEntry {
  return {
    id: row.id,
    mediaItemId: row.media_item_id,
    episodeId: row.episode_id,
    watchedAt: row.watched_at,
    createdAt: row.created_at,
  };
}
