import type { MediaItem } from '@/types/models';

export type ImdbBatchCandidate = Pick<MediaItem, 'id' | 'mediaType' | 'tmdbId' | 'imdbId'>;

export interface ImdbBatchClient {
  hasTmdbAccess(): Promise<boolean>;
}

export interface ImdbBatchSyncOptions {
  client: ImdbBatchClient;
  items: readonly ImdbBatchCandidate[];
  refresh: (candidate: ImdbBatchCandidate) => Promise<{ imdbRating: number | null }>;
  onProgress?: (done: number, total: number) => void;
}

export interface ImdbBatchSyncResult {
  updated: number;
  withoutRating: number;
  waitingForConnection: number;
}

export async function runImdbBatchSync({
  client,
  items,
  refresh,
  onProgress,
}: ImdbBatchSyncOptions): Promise<ImdbBatchSyncResult> {
  let hasAccess = false;
  try {
    hasAccess = await client.hasTmdbAccess();
  } catch {
    hasAccess = false;
  }

  const queue = hasAccess ? [...items] : items.filter((item) => item.imdbId !== null);
  const waitingForConnection = items.length - queue.length;

  let updated = 0;
  let withoutRating = 0;

  for (let index = 0; index < queue.length; index += 1) {
    onProgress?.(index, queue.length);
    const candidate = queue[index];
    if (!candidate) continue;
    try {
      const result = await refresh(candidate);
      if (result.imdbRating !== null) updated += 1;
      else withoutRating += 1;
    } catch {
      withoutRating += 1;
    }
  }

  onProgress?.(queue.length, queue.length);

  return { updated, withoutRating, waitingForConnection };
}
