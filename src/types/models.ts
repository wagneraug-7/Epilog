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
  /** Avaliação pessoal do título, de 0.1 a 10.0. */
  userRating: number | null;
  /** Resenha ou anotações pessoais sobre o título. */
  notes: string | null;
  /** Identificador IMDb (ex.: `tt0133093`), quando disponível via TMDB. */
  imdbId: string | null;
  /** Nota IMDb (0.1–10.0) obtida pelo Cinemeta, quando disponível. */
  imdbRating: number | null;
  /** Plataformas onde assistir/alugar/comprar no Brasil (cache local). */
  watchProviders: WatchProviders | null;
}

/** Plataforma de streaming, aluguel ou compra de um título. */
export interface WatchProvider {
  providerId: number;
  providerName: string;
  logoPath: string | null;
}

/**
 * Onde assistir/alugar/comprar, restrito à região `BR`.
 *
 * Listas vazias significam que o TMDB não cadastrou provedores daquela
 * categoria no Brasil.
 */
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
  /** Média das avaliações dos episódios da série, de 0.1 a 10.0. */
  episodeAverageRating: number | null;
  /** Quantidade de episódios da série que possuem avaliação. */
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
  /** Avaliação pessoal do episódio, de 0.1 a 10.0. */
  userRating: number | null;
  /** Anotações pessoais sobre o episódio. */
  notes: string | null;
  /** Nota IMDb do episódio (0.1–10.0), quando disponível. */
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
  /** Nota IMDb do episódio, quando conhecida. */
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
  /** Identificador IMDb vindo do TMDB (ex.: `tt0133093`). */
  imdbId?: string | null;
  /** Nota IMDb enriquecida pelo Cinemeta. */
  imdbRating?: number | null;
  /** Onde assistir/alugar/comprar no Brasil. */
  watchProviders?: WatchProviders | null;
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

/** Uma visualização registrada (um filme ou um episódio). */
export interface WatchHistoryEntry {
  id: number;
  mediaItemId: number;
  /** `null` para filmes; preenchido para episódios. */
  episodeId: number | null;
  watchedAt: string;
  createdAt: string;
}

/** Evento de visualização já enriquecido para a timeline global. */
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

/** Contagem de títulos da biblioteca por status. */
export type LibraryStatusCounts = Record<LibraryStatus, number>;

/** Estatísticas agregadas da biblioteca e do histórico de visualizações. */
export interface LibraryStats {
  /** Filmes + séries cadastrados. */
  totalTitles: number;
  /** Filmes com `status = 'COMPLETED'`. */
  completedMovies: number;
  /** Episódios únicos marcados como assistidos. */
  watchedEpisodes: number;
  /** Visualizações de filmes no histórico (inclui rewatches). */
  totalMovieWatches: number;
  /** Visualizações de episódios no histórico (inclui rewatches). */
  totalEpisodeWatches: number;
  /** Tempo real assistido, em minutos, calculado a partir do histórico. */
  totalWatchMinutes: number;
  /** Títulos agrupados por status. */
  byStatus: LibraryStatusCounts;
}
