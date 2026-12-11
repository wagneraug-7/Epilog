import type { TmdbMediaDetails, TmdbSeriesBundle } from '@/services/tmdb/types';
import type { ImdbEpisodeRating } from '@/services/imdb/cinemetaService';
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
    imdbId: details.imdbId,
    watchProviders: details.watchProviders,
  };
}

function indexEpisodeRatings(
  ratings: readonly ImdbEpisodeRating[] | undefined
): Map<string, number> {
  const index = new Map<string, number>();
  for (const rating of ratings ?? []) {
    index.set(`${rating.seasonNumber}:${rating.episodeNumber}`, rating.rating);
  }
  return index;
}

/**
 * Converte as temporadas de um pacote do TMDB no formato local.
 *
 * A temporada 0 (especiais) é preservada quando veio do TMDB e fica ordenada
 * numericamente antes das temporadas regulares — mesma ordem usada por
 * `getSeasonsWithProgress` na interface. As notas IMDb por episódio são
 * aplicadas quando fornecidas.
 */
export function toGeneratedSeasonsFromBundle(
  bundle: TmdbSeriesBundle,
  episodeRatings?: readonly ImdbEpisodeRating[]
): GeneratedSeason[] {
  const ratingIndex = indexEpisodeRatings(episodeRatings);
  return [...bundle.seasons]
    .filter((season) => season.seasonNumber >= 0)
    .sort((a, b) => a.seasonNumber - b.seasonNumber)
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
        imdbRating:
          ratingIndex.get(`${season.seasonNumber}:${episode.episodeNumber}`) ?? null,
      })),
    }));
}

/**
 * Converte um pacote de série (detalhes + temporadas) no formato de criação local.
 *
 * `totalSeasons` conta apenas temporadas regulares (>= 1), como o TMDB faz:
 * especiais não distorcem a contagem oficial da série.
 */
export function createInputFromTmdbSeries(
  bundle: TmdbSeriesBundle,
  status: LibraryStatus,
  episodeRatings?: readonly ImdbEpisodeRating[]
): CreateMediaInput {
  const seasons = toGeneratedSeasonsFromBundle(bundle, episodeRatings);
  const regularSeasonCount = seasons.filter((season) => season.seasonNumber > 0).length;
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
    totalSeasons: regularSeasonCount || bundle.media.totalSeasons,
    isManual: false,
    metadataUpdatedAt: nowIso(),
    imdbId: bundle.media.imdbId,
    watchProviders: bundle.media.watchProviders,
    seasons,
  };
}
