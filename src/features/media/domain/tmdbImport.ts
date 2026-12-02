import type { TmdbMediaDetails, TmdbSeriesBundle } from '@/services/tmdb/types';
import type { CreateMediaInput, GeneratedSeason, LibraryStatus } from '@/types/models';
import { nowIso } from '@/utils/date';

/** Converte os detalhes de um filme do TMDB no formato de criação local. */
export function createInputFromTmdbMovie(
  details: TmdbMediaDetails,
  status: LibraryStatus
): CreateMediaInput {
  return {
    tmdbId: details.tmdbId,
    mediaType: 'movie',
    title: details.title,
    originalTitle: details.originalTitle,
    overview: details.overview,
    posterPath: details.posterPath,
    releaseYear: details.releaseYear,
    genres: details.genres,
    runtime: details.runtime,
    status,
    productionStatus: details.productionStatus,
    totalSeasons: null,
    isManual: false,
    metadataUpdatedAt: nowIso(),
  };
}

/**
 * Converte as temporadas de um pacote do TMDB no formato local, descartando
 * temporadas especiais (número 0).
 */
export function toGeneratedSeasonsFromBundle(
  bundle: TmdbSeriesBundle
): GeneratedSeason[] {
  return bundle.seasons
    .filter((season) => season.seasonNumber > 0)
    .map((season) => ({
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

/**
 * Converte um pacote de série (detalhes + temporadas) no formato de criação local.
 * Temporadas especiais (número 0) já são descartadas pelo cliente TMDB.
 */
export function createInputFromTmdbSeries(
  bundle: TmdbSeriesBundle,
  status: LibraryStatus
): CreateMediaInput {
  const seasons = toGeneratedSeasonsFromBundle(bundle);
  return {
    tmdbId: bundle.media.tmdbId,
    mediaType: 'series',
    title: bundle.media.title,
    originalTitle: bundle.media.originalTitle,
    overview: bundle.media.overview,
    posterPath: bundle.media.posterPath,
    releaseYear: bundle.media.releaseYear,
    genres: bundle.media.genres,
    runtime: bundle.media.runtime,
    status,
    productionStatus: bundle.media.productionStatus,
    totalSeasons: seasons.length || bundle.media.totalSeasons,
    isManual: false,
    metadataUpdatedAt: nowIso(),
    seasons,
  };
}
