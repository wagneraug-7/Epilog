export type ShareReviewKind = 'movie' | 'series' | 'episode';

export interface ShareReviewData {
  kind: ShareReviewKind;
  title: string;
  subtitle?: string | null;
  episodeCode?: string | null;
  posterPath?: string | null;
  rating?: number | null;
  notes?: string | null;
  rewatchCount?: number | null;
  rewatchActive?: boolean;
}

export interface ShareRankingEntry {
  rank: number;
  title: string;
  subtitle?: string | null;
  rating: number;
  posterPath?: string | null;
}

export function shareReviewKindLabel(kind: ShareReviewKind): string {
  switch (kind) {
    case 'movie':
      return 'Filme';
    case 'series':
      return 'Série';
    case 'episode':
    default:
      return 'Episódio';
  }
}
