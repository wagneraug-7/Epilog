import type { LibraryStatus } from '@/types/models';

export const STATUS_LABELS: Record<LibraryStatus, string> = {
  PLANNED: 'Quero assistir',
  WATCHING: 'Assistindo',
  COMPLETED: 'Concluído',
  PAUSED: 'Pausado',
  DROPPED: 'Abandonado',
  REWATCHING: 'Reassistindo',
};

export const STATUS_SHORT_LABELS: Record<LibraryStatus, string> = {
  PLANNED: 'Planejado',
  WATCHING: 'Assistindo',
  COMPLETED: 'Concluído',
  PAUSED: 'Pausado',
  DROPPED: 'Abandonado',
  REWATCHING: 'Reassistindo',
};

export const STATUS_PLURAL_LABELS: Record<LibraryStatus, string> = {
  PLANNED: 'Quero assistir',
  WATCHING: 'Assistindo',
  COMPLETED: 'Concluídos',
  PAUSED: 'Pausados',
  DROPPED: 'Abandonados',
  REWATCHING: 'Reassistindo',
};

export const STATUS_DESCRIPTIONS: Record<LibraryStatus, string> = {
  PLANNED: 'Guardado para assistir depois.',
  WATCHING: 'Acompanhando no momento.',
  COMPLETED: 'Finalizado por você.',
  PAUSED: 'Pausado por enquanto.',
  DROPPED: 'Você decidiu não continuar.',
  REWATCHING: 'Revendo a série do começo, contando um novo ciclo.',
};

export const STATUS_ORDER: LibraryStatus[] = [
  'PLANNED',
  'WATCHING',
  'PAUSED',
  'COMPLETED',
  'REWATCHING',
  'DROPPED',
];

export function statusLabel(status: LibraryStatus): string {
  return STATUS_LABELS[status];
}

export type LibraryTabKey =
  | 'all'
  | 'movies'
  | 'series'
  | 'watching'
  | 'planned'
  | 'completed'
  | 'paused'
  | 'dropped'
  | 'rewatching';

export const LIBRARY_TABS: { key: LibraryTabKey; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'movies', label: 'Filmes' },
  { key: 'series', label: 'Séries' },
  { key: 'watching', label: 'Assistindo' },
  { key: 'planned', label: 'Quero assistir' },
  { key: 'completed', label: 'Concluídos' },
  { key: 'rewatching', label: 'Reassistindo' },
  { key: 'paused', label: 'Pausados' },
  { key: 'dropped', label: 'Abandonados' },
];

const PRODUCTION_STATUS_LABELS: Record<string, string> = {
  'returning series': 'Em exibição',
  ended: 'Encerrada',
  canceled: 'Cancelada',
  cancelled: 'Cancelada',
  'in production': 'Em produção',
  planned: 'Planejada',
  pilot: 'Piloto',
};

export function productionStatusLabel(status: string | null | undefined): string | null {
  if (!status) return null;
  return PRODUCTION_STATUS_LABELS[status.trim().toLowerCase()] ?? status;
}
