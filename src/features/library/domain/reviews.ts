import type { MediaItemWithProgress } from '@/types/models';

/** Notas/resenha considerada escrita apenas quando há texto não vazio. */
export function writtenNotes(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function hasWrittenNotes(value: string | null | undefined): boolean {
  return writtenNotes(value) !== null;
}

export interface SeriesReviewSummary {
  item: MediaItemWithProgress;
  /** Resenha geral da série, já sem espaços nas pontas. */
  generalNotes: string | null;
  /** Quantidade de episódios com anotação escrita. */
  commentedEpisodeCount: number;
}

export interface MovieReviewSummary {
  item: MediaItemWithProgress;
  notes: string;
}

function byTitle(a: MediaItemWithProgress, b: MediaItemWithProgress): number {
  return a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base', numeric: true });
}

/**
 * Filtra séries que têm resenha geral ou ao menos um episódio comentado.
 *
 * `counts` vem de `getCommentedEpisodeCounts`, indexado pelo id da série.
 */
export function buildSeriesReviewSummaries(
  items: readonly MediaItemWithProgress[],
  counts: ReadonlyMap<number, number>
): SeriesReviewSummary[] {
  return items
    .filter((item) => item.mediaType === 'series')
    .map((item) => ({
      item,
      generalNotes: writtenNotes(item.notes),
      commentedEpisodeCount: counts.get(item.id) ?? 0,
    }))
    .filter(
      (summary) => summary.generalNotes !== null || summary.commentedEpisodeCount > 0
    )
    .sort((a, b) => byTitle(a.item, b.item));
}

/** Filtra filmes com anotação escrita e mantém apenas o texto normalizado. */
export function buildMovieReviewSummaries(
  items: readonly MediaItemWithProgress[]
): MovieReviewSummary[] {
  const summaries: MovieReviewSummary[] = [];
  for (const item of items) {
    if (item.mediaType !== 'movie') continue;
    const notes = writtenNotes(item.notes);
    if (!notes) continue;
    summaries.push({ item, notes });
  }
  return summaries.sort((a, b) => byTitle(a.item, b.item));
}

function episodeLabel(count: number): string {
  return count === 1 ? '1 episódio comentado' : `${count} episódios comentados`;
}

/** Texto exato do contador exibido no card da série. */
export function seriesReviewCountLabel(summary: {
  generalNotes: string | null;
  commentedEpisodeCount: number;
}): string {
  const hasGeneral = summary.generalNotes !== null;
  const count = summary.commentedEpisodeCount;
  if (hasGeneral && count > 0) {
    return `Resenha geral + ${episodeLabel(count)}`;
  }
  if (hasGeneral) return 'Resenha geral';
  return episodeLabel(count);
}
