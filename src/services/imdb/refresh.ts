import type { SqlExecutor } from '@/database/executor';
import { updateMediaImdbMetadata } from '@/database/repositories/mediaRepository';
import { backfillEpisodeImdbRatings } from '@/database/repositories/seriesRepository';
import type { TmdbClient } from '@/services/tmdb/client';
import type { MediaItem } from '@/types/models';
import { fetchImdbMetadata, type FetchImdbRatingOptions } from './cinemetaService';

/** Fonte TMDB mínima necessária para descobrir o `imdb_id` do título. */
export type TmdbImdbSource = Pick<TmdbClient, 'getMovieDetails' | 'getSeriesDetails'>;

export interface RefreshMediaImdbOptions {
  db: SqlExecutor;
  client: TmdbImdbSource;
  item: Pick<MediaItem, 'id' | 'mediaType' | 'tmdbId' | 'imdbId'>;
  fetchImpl?: typeof fetch;
}

export interface RefreshMediaImdbResult {
  /** `false` quando não havia `tmdb_id` nem `imdb_id` para consultar. */
  attempted: boolean;
  imdbId: string | null;
  imdbRating: number | null;
  /** Notas de episódios gravadas (apenas em séries). */
  episodesUpdated: number;
}

const NOT_ATTEMPTED: RefreshMediaImdbResult = {
  attempted: false,
  imdbId: null,
  imdbRating: null,
  episodesUpdated: 0,
};

/**
 * Atualiza `imdb_id` e `imdb_rating` de um título — a função unificada usada
 * pelo preenchimento silencioso das telas de detalhe e pela sincronização em
 * lote das Configurações.
 *
 * Fluxo:
 * 1. descobre o `imdb_id` no TMDB (detalhes + `external_ids`) e aproveita o
 *    cache de provedores (`watch/providers`) que vem na mesma resposta;
 * 2. consulta a nota na cadeia Cinemeta → JSON-LD IMDb → `api.imdbapi.dev`;
 * 3. grava no SQLite sem sobrescrever dados existentes;
 * 4. em séries, faz o backfill das notas dos episódios.
 */
export async function refreshMediaImdb({
  db,
  client,
  item,
  fetchImpl,
}: RefreshMediaImdbOptions): Promise<RefreshMediaImdbResult> {
  const imdbOptions: FetchImdbRatingOptions = fetchImpl ? { fetchImpl } : {};

  // Sem TMDB: ainda dá para preencher a nota a partir de um `imdb_id` salvo.
  if (!item.tmdbId) {
    if (!item.imdbId) return NOT_ATTEMPTED;
    const imdb = await fetchImdbMetadata(item.imdbId, item.mediaType, imdbOptions);
    if (imdb.rating === null) {
      return { attempted: true, imdbId: item.imdbId, imdbRating: null, episodesUpdated: 0 };
    }
    await updateMediaImdbMetadata(db, item.id, { imdbRating: imdb.rating });
    return { attempted: true, imdbId: item.imdbId, imdbRating: imdb.rating, episodesUpdated: 0 };
  }

  const details =
    item.mediaType === 'movie'
      ? await client.getMovieDetails(item.tmdbId)
      : await client.getSeriesDetails(item.tmdbId);

  const imdb = await fetchImdbMetadata(details.imdbId, item.mediaType, imdbOptions);

  await updateMediaImdbMetadata(db, item.id, {
    imdbId: details.imdbId,
    imdbRating: imdb.rating,
    watchProviders: details.watchProviders,
  });

  let episodesUpdated = 0;
  if (item.mediaType === 'series' && imdb.episodes.length > 0) {
    episodesUpdated = await backfillEpisodeImdbRatings(db, item.id, imdb.episodes);
  }

  return {
    attempted: true,
    imdbId: details.imdbId ?? item.imdbId,
    imdbRating: imdb.rating,
    episodesUpdated,
  };
}
