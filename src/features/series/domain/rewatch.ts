import type { LibraryStatus, MediaType } from '@/types/models';

export interface RewatchEligibilityInput {
  mediaType: MediaType;
  status: LibraryStatus;
  rewatchCount: number;
}

export interface RewatchProgressInput {
  totalEpisodes: number;
  watchedEpisodes: number;
}

export function canStartSeriesRewatch(item: RewatchEligibilityInput): boolean {
  if (item.mediaType !== 'series') return false;
  if (item.status === 'REWATCHING') return false;
  if (item.status === 'WATCHING') return false;
  return item.status === 'COMPLETED' || item.rewatchCount >= 1;
}

export function isRewatchActive(status: LibraryStatus): boolean {
  return status === 'REWATCHING';
}

export function rewatchBadgeLabel(
  status: LibraryStatus,
  rewatchCount: number
): string | null {
  if (status === 'REWATCHING') return 'Reassistindo';
  if (rewatchCount <= 0) return null;
  return `↻ ${rewatchCount}x`;
}

export function rewatchCountLabel(count: number): string {
  if (count <= 0) return 'Nenhum ciclo concluído';
  return count === 1 ? '1 ciclo concluído' : `${count} ciclos concluídos`;
}

export function hasCompletedRewatchCycle(
  status: LibraryStatus,
  progress: RewatchProgressInput
): boolean {
  if (status !== 'REWATCHING') return false;
  if (progress.totalEpisodes <= 0) return false;
  return progress.watchedEpisodes >= progress.totalEpisodes;
}
