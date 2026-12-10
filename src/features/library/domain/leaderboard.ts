import type { MediaItemWithProgress, MediaType } from '@/types/models';

export interface LeaderboardEntry {
  item: MediaItemWithProgress;
  /** Posição no ranking, começando em 1. */
  rank: number;
  /** Nota geral do título; entradas sem nota nunca entram. */
  rating: number;
  /** Média dos episódios (apenas séries com episódios avaliados). */
  episodeAverageRating: number | null;
}

function compareNullableNumberDesc(
  a: number | null,
  b: number | null
): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}

function compareNullableDateDesc(
  a: string | null,
  b: string | null
): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b.localeCompare(a);
}

/**
 * Monta o ranking individual de um único tipo de mídia.
 *
 * - Filtra estritamente `mediaType` (séries nunca se misturam com filmes).
 * - Inclui apenas títulos com nota pessoal (`userRating !== null`).
 * - Ordena por nota geral, depois pela média dos episódios (somente séries,
 *   com nulos ao final), depois pela última visualização/atividade.
 */
export function buildLeaderboard(
  items: readonly MediaItemWithProgress[],
  mediaType: MediaType
): LeaderboardEntry[] {
  return items
    .filter((item) => item.mediaType === mediaType && item.userRating !== null)
    .sort((a, b) => {
      const ratingDiff = (b.userRating ?? 0) - (a.userRating ?? 0);
      if (ratingDiff !== 0) return ratingDiff;

      if (mediaType === 'series') {
        const averageDiff = compareNullableNumberDesc(
          a.episodeAverageRating,
          b.episodeAverageRating
        );
        if (averageDiff !== 0) return averageDiff;
      }

      const watchedDiff = compareNullableDateDesc(a.lastWatchedAt, b.lastWatchedAt);
      if (watchedDiff !== 0) return watchedDiff;

      const activityDiff = b.lastActivityAt.localeCompare(a.lastActivityAt);
      if (activityDiff !== 0) return activityDiff;

      return a.title.localeCompare(b.title, 'pt-BR', {
        sensitivity: 'base',
        numeric: true,
      });
    })
    .map((item, index) => ({
      item,
      rank: index + 1,
      rating: item.userRating as number,
      episodeAverageRating: item.episodeAverageRating,
    }));
}
