import { useMemo } from 'react';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import { createTmdbClient } from './client';
import type { TmdbClient } from './client';

/** Chave opcional definida em `.env` (EXPO_PUBLIC_TMDB_API_KEY). */
export const envTmdbApiKey: string | null =
  typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_TMDB_API_KEY
    ? process.env.EXPO_PUBLIC_TMDB_API_KEY.trim() || null
    : null;

/**
 * Cliente TMDB ligado ao banco atual. A chave salva nas configurações tem
 * prioridade sobre a variável de ambiente.
 */
export function useTmdbClient(): TmdbClient {
  const db = useDatabaseExecutor();
  return useMemo(() => createTmdbClient(db, { envApiKey: envTmdbApiKey }), [db]);
}
