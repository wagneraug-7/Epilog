import type { MediaItemWithProgress } from '@/types/models';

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
  generalNotes: string | null;
  commentedEpisodeCount: number;
}

export interface MovieReviewSummary {
  item: MediaItemWithProgress;
  notes: string;
}

function byTitle(a: MediaItemWithProgress, b: MediaItemWithProgress): number {
  return a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base', numeric: true });
}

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
