export type MediaType = 'movie' | 'series';

export type LibraryStatus = 'PLANNED' | 'WATCHING' | 'COMPLETED' | 'PAUSED' | 'DROPPED';

export const LIBRARY_STATUSES: LibraryStatus[] = [
  'PLANNED',
  'WATCHING',
  'COMPLETED',
  'PAUSED',
  'DROPPED',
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
}

export interface MediaItemWithProgress extends MediaItem {
  episodeCount: number;
  watchedEpisodeCount: number;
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
