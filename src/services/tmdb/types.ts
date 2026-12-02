export type TmdbMediaType = 'movie' | 'series';
export type TmdbSearchFilter = 'all' | TmdbMediaType;

export interface TmdbSearchItem {
  tmdbId: number;
  mediaType: TmdbMediaType;
  title: string;
  originalTitle: string | null;
  overview: string | null;
  posterPath: string | null;
  releaseYear: number | null;
  popularity: number;
}

export interface TmdbMediaDetails {
  tmdbId: number;
  mediaType: TmdbMediaType;
  title: string;
  originalTitle: string | null;
  overview: string | null;
  posterPath: string | null;
  releaseYear: number | null;
  genres: string[];
  runtime: number | null;
  productionStatus: string | null;
  totalSeasons: number | null;
}

export interface TmdbSeasonEpisode {
  episodeNumber: number;
  tmdbId: number | null;
  name: string | null;
  overview: string | null;
  airDate: string | null;
  runtime: number | null;
  stillPath: string | null;
}

export interface TmdbSeasonBundle {
  seasonNumber: number;
  tmdbId: number | null;
  name: string | null;
  overview: string | null;
  airDate: string | null;
  posterPath: string | null;
  episodes: TmdbSeasonEpisode[];
}

export interface TmdbSeriesBundle {
  media: TmdbMediaDetails;
  seasons: TmdbSeasonBundle[];
  warnings: string[];
}

// --- Formatos brutos da API (apenas os campos usados) ---

export interface RawMovieSearchResponse {
  page: number;
  results: {
    id: number;
    title?: string;
    original_title?: string;
    overview?: string;
    poster_path?: string | null;
    release_date?: string;
    popularity?: number;
  }[];
  total_results: number;
}

export interface RawTvSearchResponse {
  page: number;
  results: {
    id: number;
    name?: string;
    original_name?: string;
    overview?: string;
    poster_path?: string | null;
    first_air_date?: string;
    popularity?: number;
  }[];
  total_results: number;
}

export interface RawMovieDetails {
  id: number;
  title?: string;
  original_title?: string;
  overview?: string;
  poster_path?: string | null;
  release_date?: string;
  genres?: { id: number; name: string }[];
  runtime?: number | null;
  status?: string;
}

export interface RawTvDetails {
  id: number;
  name?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  first_air_date?: string;
  genres?: { id: number; name: string }[];
  episode_run_time?: number[];
  runtime?: number | null;
  status?: string;
  number_of_seasons?: number;
  seasons?: {
    id: number;
    season_number: number;
    name?: string;
    overview?: string;
    air_date?: string | null;
    poster_path?: string | null;
    episode_count?: number;
  }[];
}

export interface RawSeasonDetails {
  id?: number;
  season_number: number;
  name?: string;
  overview?: string;
  air_date?: string | null;
  poster_path?: string | null;
  episodes?: {
    id: number;
    episode_number: number;
    name?: string;
    overview?: string;
    air_date?: string | null;
    runtime?: number | null;
    still_path?: string | null;
  }[];
}
