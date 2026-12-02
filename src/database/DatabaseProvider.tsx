import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import type { SqlExecutor } from './executor';
import { openAppDatabase } from './expoDatabase';

type DatabaseStatus = 'loading' | 'ready' | 'error';

interface DatabaseContextValue {
  db: SqlExecutor | null;
  status: DatabaseStatus;
  error: string | null;
  retry: () => void;
}

const DatabaseContext = createContext<DatabaseContextValue | null>(null);

export function DatabaseProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<SqlExecutor | null>(null);
  const [status, setStatus] = useState<DatabaseStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    openAppDatabase()
      .then((executor) => {
        if (cancelled) return;
        setDb(executor);
        setStatus('ready');
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        const message =
          cause instanceof Error ? cause.message : 'Não foi possível abrir o banco local.';
        setError(message);
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setStatus('loading');
    setError(null);
    setAttempt((value) => value + 1);
  }, []);

  const value = useMemo<DatabaseContextValue>(
    () => ({ db, status, error, retry }),
    [db, status, error, retry]
  );

  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}

export function useDatabase(): DatabaseContextValue {
  const context = useContext(DatabaseContext);
  if (!context) {
    throw new Error('useDatabase deve ser usado dentro de DatabaseProvider.');
  }
  return context;
}

/** Use apenas dentro de telas renderizadas após o banco estar pronto. */
export function useDatabaseExecutor(): SqlExecutor {
  const { db } = useDatabase();
  if (!db) {
    throw new Error('O banco de dados ainda não está pronto.');
  }
  return db;
}
