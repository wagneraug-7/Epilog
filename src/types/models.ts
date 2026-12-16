export type MediaType = 'movie' | 'series';

export type LibraryStatus =
  | 'PLANNED'
  | 'WATCHING'
  | 'COMPLETED'
  | 'PAUSED'
  | 'DROPPED'
  | 'REWATCHING';

export const LIBRARY_STATUSES: LibraryStatus[] = [
  'PLANNED',
  'WATCHING',
  'COMPLETED',
  'PAUSED',
  'DROPPED',
  'REWATCHING',
];

export interface MediaItem {
  id: number;
  tmdbId: number | null;
  mediaType: MediaType;
  title: string;
  originalTitle: string | null;
  overview: string | null;
  posterPath: string | null;
  releaseYear: number | null;
  genres: string[];
  runtime: number | null;
  status: LibraryStatus;
  productionStatus: string | null;
  totalSeasons: number | null;
  isManual: boolean;
  dateAdded: string;
  completedAt: string | null;
  lastActivityAt: string;
  lastWatchedAt: string | null;
  metadataUpdatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  userRating: number | null;
  notes: string | null;
  imdbId: string | null;
  imdbRating: number | null;
  watchProviders: WatchProviders | null;
  rewatchCount: number;
}

export interface WatchProvider {
  providerId: number;
  providerName: string;
  logoPath: string | null;
}

export interface WatchProviders {
  region: 'BR';
  link: string | null;
  flatrate: WatchProvider[];
  rent: WatchProvider[];
  buy: WatchProvider[];
}

export interface MediaItemWithProgress extends MediaItem {
  episodeCount: number;
  watchedEpisodeCount: number;
  episodeAverageRating: number | null;
  ratedEpisodeCount: number;
}

export interface Season {
  id: number;
  mediaItemId: number;
  seasonNumber: number;
  tmdbId: number | null;
  name: string | null;
  overview: string | null;
  airDate: string | null;
  posterPath: string | null;
  totalEpisodes: number;
}

export interface SeasonWithProgress extends Season {
  episodeCount: number;
  watchedEpisodeCount: number;
}

export interface Episode {
  id: number;
  seasonId: number;
  seasonNumber: number;
  episodeNumber: number;
  tmdbId: number | null;
  name: string | null;
  overview: string | null;
  airDate: string | null;
  runtime: number | null;
  stillPath: string | null;
  watched: boolean;
  watchedAt: string | null;
  userRating: number | null;
  notes: string | null;
  imdbRating: number | null;
}

export interface EpisodeRef {
  seasonNumber: number;
  episodeNumber: number;
  name: string | null;
  airDate: string | null;
}

export interface GeneratedEpisode {
  episodeNumber: number;
  name?: string | null;
  overview?: string | null;
  airDate?: string | null;
  runtime?: number | null;
  stillPath?: string | null;
  tmdbId?: number | null;
  watched?: boolean;
  watchedAt?: string | null;
  userRating?: number | null;
  notes?: string | null;
  imdbRating?: number | null;
}

export interface GeneratedSeason {
  seasonNumber: number;
  tmdbId?: number | null;
  name?: string | null;
  overview?: string | null;
  airDate?: string | null;
  posterPath?: string | null;
  episodes: GeneratedEpisode[];
}

export interface CreateMediaInput {
  tmdbId?: number | null;
  mediaType: MediaType;
  title: string;
  originalTitle?: string | null;
  overview?: string | null;
  posterPath?: string | null;
  releaseYear?: number | null;
  genres?: string[];
  runtime?: number | null;
  status?: LibraryStatus;
  productionStatus?: string | null;
  totalSeasons?: number | null;
  isManual?: boolean;
  dateAdded?: string;
  completedAt?: string | null;
  metadataUpdatedAt?: string | null;
  imdbId?: string | null;
  imdbRating?: number | null;
  watchProviders?: WatchProviders | null;
  rewatchCount?: number;
  seasons?: GeneratedSeason[];
}

export interface UpdateMediaMetadataInput {
  title?: string;
  originalTitle?: string | null;
  overview?: string | null;
  posterPath?: string | null;
  releaseYear?: number | null;
  genres?: string[];
  runtime?: number | null;
  productionStatus?: string | null;
  totalSeasons?: number | null;
  imdbId?: string | null;
  imdbRating?: number | null;
  watchProviders?: WatchProviders | null;
  seasons?: GeneratedSeason[];
}

export type MediaSort = 'title' | 'added' | 'recent';

export interface MediaFilter {
  mediaTypes?: MediaType[];
  statuses?: LibraryStatus[];
  search?: string;
  sort?: MediaSort;
  limit?: number;
}

export interface NextEpisodeInfo {
  mediaItemId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  seasonNumber: number;
  episodeNumber: number;
  episodeName: string | null;
  airDate: string | null;
  watchedEpisodes: number;
  totalEpisodes: number;
}

export interface WatchHistoryEntry {
  id: number;
  mediaItemId: number;
  episodeId: number | null;
  watchedAt: string;
  createdAt: string;
}

export interface RecentWatchEvent {
  id: number;
  mediaItemId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  episodeId: number | null;
  seasonId: number | null;
  seasonNumber: number | null;
  episodeNumber: number | null;
  episodeName: string | null;
  watchedAt: string;
}

export type LibraryStatusCounts = Record<LibraryStatus, number>;

export interface LibraryStats {
  totalTitles: number;
  completedMovies: number;
  watchedEpisodes: number;
  totalMovieWatches: number;
  totalEpisodeWatches: number;
  totalWatchMinutes: number;
  rewatchCycles: number;
  byStatus: LibraryStatusCounts;
}
