import { STATUS_PLURAL_LABELS } from './status';
import type { LibraryStatus, MediaItemWithProgress } from '@/types/models';

export type LibrarySortOption =
  | 'recent_activity'
  | 'status'
  | 'title_asc'
  | 'title_desc'
  | 'release_year_desc'
  | 'release_year_asc'
  | 'progress_desc'
  | 'rating_desc'
  | 'date_added_desc';

export interface LibrarySortOptionMeta {
  value: LibrarySortOption;
  /** Rótulo completo exibido no seletor de ordenação. */
  label: string;
  /** Rótulo compacto usado no botão acima da lista. */
  shortLabel: string;
  /** Descrição curta em pt-BR. */
  description: string;
}

export const LIBRARY_SORT_OPTIONS: LibrarySortOptionMeta[] = [
  {
    value: 'recent_activity',
    label: 'Atividade recente',
    shortLabel: 'Recentes',
    description: 'Títulos com movimento mais recente no topo.',
  },
  {
    value: 'status',
    label: 'Por status',
    shortLabel: 'Status',
    description: 'Assistindo, Quero assistir, Pausados, Concluídos e Abandonados.',
  },
  {
    value: 'title_asc',
    label: 'Ordem alfabética (A-Z)',
    shortLabel: 'A-Z',
    description: 'Títulos em ordem alfabética crescente.',
  },
  {
    value: 'title_desc',
    label: 'Ordem alfabética (Z-A)',
    shortLabel: 'Z-A',
    description: 'Títulos em ordem alfabética decrescente.',
  },
  {
    value: 'release_year_desc',
    label: 'Ano de lançamento (mais recentes)',
    shortLabel: 'Ano ↓',
    description: 'Lançamentos mais recentes primeiro; títulos sem ano ao final.',
  },
  {
    value: 'release_year_asc',
    label: 'Ano de lançamento (mais antigos)',
    shortLabel: 'Ano ↑',
    description: 'Lançamentos mais antigos primeiro; títulos sem ano ao final.',
  },
  {
    value: 'progress_desc',
    label: 'Maior progresso',
    shortLabel: 'Progresso',
    description: 'Séries pelo percentual concluído; filmes concluídos primeiro.',
  },
  {
    value: 'rating_desc',
    label: 'Maior nota pessoal',
    shortLabel: 'Nota',
    description: 'Títulos com as maiores notas primeiro; sem nota ao final.',
  },
  {
    value: 'date_added_desc',
    label: 'Adicionados recentemente',
    shortLabel: 'Adicionados',
    description: 'Títulos adicionados recentemente no topo.',
  },
];

/** Ordem canônica de agrupamento por status na Biblioteca. */
const STATUS_GROUP_ORDER: LibraryStatus[] = [
  'WATCHING',
  'PLANNED',
  'PAUSED',
  'COMPLETED',
  'DROPPED',
];

const STATUS_RANK = new Map<LibraryStatus, number>(
  STATUS_GROUP_ORDER.map((status, index) => [status, index])
);

function compareTitle(a: MediaItemWithProgress, b: MediaItemWithProgress): number {
  return a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base', numeric: true });
}

function compareActivityDesc(
  a: MediaItemWithProgress,
  b: MediaItemWithProgress
): number {
  return b.lastActivityAt.localeCompare(a.lastActivityAt);
}

function compareReleaseYear(
  a: MediaItemWithProgress,
  b: MediaItemWithProgress,
  direction: 'asc' | 'desc'
): number {
  if (a.releaseYear === null && b.releaseYear === null) return 0;
  if (a.releaseYear === null) return 1;
  if (b.releaseYear === null) return -1;
  return direction === 'desc'
    ? b.releaseYear - a.releaseYear
    : a.releaseYear - b.releaseYear;
}

function compareRatingDesc(
  a: MediaItemWithProgress,
  b: MediaItemWithProgress
): number {
  if (a.userRating === null && b.userRating === null) return 0;
  if (a.userRating === null) return 1;
  if (b.userRating === null) return -1;
  return b.userRating - a.userRating;
}

/**
 * Progresso exibido na ordenação: séries usam episódios regulares assistidos;
 * filmes concluídos valem 100% e os demais 0%.
 */
export function getLibraryProgress(item: MediaItemWithProgress): number {
  if (item.mediaType === 'series') {
    if (item.episodeCount <= 0) return 0;
    return Math.min(
      100,
      Math.max(0, (item.watchedEpisodeCount / item.episodeCount) * 100)
    );
  }
  return item.status === 'COMPLETED' ? 100 : 0;
}

/** Retorna uma nova lista ordenada, sem mutar a entrada. */
export function sortLibraryItems(
  items: readonly MediaItemWithProgress[],
  sortBy: LibrarySortOption
): MediaItemWithProgress[] {
  const sorted = [...items];

  switch (sortBy) {
    case 'status':
      sorted.sort((a, b) => {
        const rankA = STATUS_RANK.get(a.status) ?? STATUS_GROUP_ORDER.length;
        const rankB = STATUS_RANK.get(b.status) ?? STATUS_GROUP_ORDER.length;
        return rankA - rankB || compareActivityDesc(a, b) || compareTitle(a, b);
      });
      break;
    case 'title_asc':
      sorted.sort(compareTitle);
      break;
    case 'title_desc':
      sorted.sort((a, b) => compareTitle(b, a));
      break;
    case 'release_year_desc':
      sorted.sort(
        (a, b) =>
          compareReleaseYear(a, b, 'desc') ||
          compareActivityDesc(a, b) ||
          compareTitle(a, b)
      );
      break;
    case 'release_year_asc':
      sorted.sort(
        (a, b) =>
          compareReleaseYear(a, b, 'asc') ||
          compareActivityDesc(a, b) ||
          compareTitle(a, b)
      );
      break;
    case 'progress_desc':
      sorted.sort(
        (a, b) =>
          getLibraryProgress(b) - getLibraryProgress(a) ||
          compareActivityDesc(a, b) ||
          compareTitle(a, b)
      );
      break;
    case 'rating_desc':
      sorted.sort(
        (a, b) =>
          compareRatingDesc(a, b) ||
          compareActivityDesc(a, b) ||
          compareTitle(a, b)
      );
      break;
    case 'date_added_desc':
      sorted.sort(
        (a, b) => b.dateAdded.localeCompare(a.dateAdded) || compareTitle(a, b)
      );
      break;
    case 'recent_activity':
    default:
      sorted.sort((a, b) => compareActivityDesc(a, b) || compareTitle(a, b));
      break;
  }

  return sorted;
}

export interface LibraryStatusSection {
  status: LibraryStatus;
  label: string;
  items: MediaItemWithProgress[];
  count: number;
}

/**
 * Agrupa por status na ordem WATCHING → PLANNED → PAUSED → COMPLETED →
 * DROPPED, descartando seções vazias. A ordem interna dos itens é preservada
 * (use `sortLibraryItems(items, 'status')` antes para ordenar por atividade).
 */
export function groupLibraryItemsByStatus(
  items: readonly MediaItemWithProgress[]
): LibraryStatusSection[] {
  const buckets = new Map<LibraryStatus, MediaItemWithProgress[]>(
    STATUS_GROUP_ORDER.map((status) => [status, []])
  );

  for (const item of items) {
    buckets.get(item.status)?.push(item);
  }

  return STATUS_GROUP_ORDER.map((status) => {
    const sectionItems = buckets.get(status) ?? [];
    return {
      status,
      label: STATUS_PLURAL_LABELS[status],
      items: sectionItems,
      count: sectionItems.length,
    };
  }).filter((section) => section.count > 0);
}
