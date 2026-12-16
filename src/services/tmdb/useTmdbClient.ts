import { useMemo } from 'react';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import { createTmdbClient } from './client';
import type { TmdbClient } from './client';

export const envTmdbApiKey: string | null =
  typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_TMDB_API_KEY
    ? process.env.EXPO_PUBLIC_TMDB_API_KEY.trim() || null
    : null;

export const envTmdbProxyUrl: string | null =
  typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_TMDB_PROXY_URL
    ? process.env.EXPO_PUBLIC_TMDB_PROXY_URL.trim() || null
    : null;

export function useTmdbClient(): TmdbClient {
  const db = useDatabaseExecutor();
  return useMemo(
    () =>
      createTmdbClient(db, {
        envApiKey: envTmdbApiKey,
        proxyUrl: envTmdbProxyUrl,
      }),
    [db]
  );
}
