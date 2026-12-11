/** Tipo de título exibido no card de avaliação compartilhada. */
export type ShareReviewKind = 'movie' | 'series' | 'episode';

export interface ShareReviewData {
  kind: ShareReviewKind;
  /** Título principal do card (nome do episódio, quando for episódio). */
  title: string;
  /** Linha de apoio: ano do título ou nome da série, no caso de episódio. */
  subtitle?: string | null;
  /** Código `T05E14`, exclusivo de episódios. */
  episodeCode?: string | null;
  posterPath?: string | null;
  rating?: number | null;
  notes?: string | null;
}

/** Uma posição do ranking pronta para o card compartilhável. */
export interface ShareRankingEntry {
  rank: number;
  title: string;
  subtitle?: string | null;
  rating: number;
  posterPath?: string | null;
}

/** Rótulos usados no cabeçalho do card de avaliação. */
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
