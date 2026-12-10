import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl } from 'react-native';

import { useLibraryVersion } from '@/state/libraryEvents';
import { useTheme } from '@/theme/ThemeProvider';

export function toErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return 'Não foi possível concluir a operação.';
}

interface AsyncState<T> {
  data: T | null;
  error: string | null;
  /** Dependências da requisição cujo resultado já foi aplicado. */
  resolvedDeps: readonly unknown[] | null;
  /** Índice do refresh manual já aplicado (para separar pull-to-refresh). */
  resolvedRefreshIndex: number;
}

export interface AsyncDataResult<T> {
  data: T | null;
  loading: boolean;
  /** Pull-to-refresh manual em andamento (não inclui revalidações da biblioteca). */
  refreshing: boolean;
  error: string | null;
  refresh: () => void;
  setData: (data: T) => void;
}

function sameDeps(a: readonly unknown[] | null, b: readonly unknown[]): boolean {
  if (!a || a.length !== b.length) return false;
  return a.every((value, index) => Object.is(value, b[index]));
}

/**
 * Carrega dados assíncronos e recarrega automaticamente quando a biblioteca
 * muda (marcar episódio, alterar status, importar backup etc.).
 *
 * O estado "carregando" é derivado da comparação entre as dependências atuais
 * e as dependências da última resposta aplicada, evitando atualizações de
 * estado síncronas dentro do efeito.
 */
export function useAsyncData<T>(
  loader: () => Promise<T>,
  deps: readonly unknown[],
  options: { trackLibrary?: boolean; enabled?: boolean } = {}
): AsyncDataResult<T> {
  const { trackLibrary = true, enabled = true } = options;
  const libraryVersion = useLibraryVersion();
  const [refreshIndex, setRefreshIndex] = useState(0);
  const [state, setState] = useState<AsyncState<T>>({
    data: null,
    error: null,
    resolvedDeps: null,
    resolvedRefreshIndex: 0,
  });

  const requestDeps: readonly unknown[] = [
    ...deps,
    libraryVersion,
    refreshIndex,
    enabled,
    trackLibrary,
  ];

  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });

  useEffect(() => {
    if (!enabled) return;
    const effectDeps = [...deps, libraryVersion, refreshIndex, enabled, trackLibrary];
    let active = true;

    loaderRef
      .current()
      .then((data) => {
        if (!active) return;
        setState({ data, error: null, resolvedDeps: effectDeps, resolvedRefreshIndex: refreshIndex });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setState((previous) => ({
          data: previous.data,
          error: toErrorMessage(error),
          resolvedDeps: effectDeps,
          resolvedRefreshIndex: refreshIndex,
        }));
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, libraryVersion, refreshIndex, enabled, trackLibrary]);

  const refresh = useCallback(() => {
    setRefreshIndex((value) => value + 1);
  }, []);

  const setData = useCallback((data: T) => {
    setState((previous) => ({ ...previous, data, error: null }));
  }, []);

  const loading = enabled && !sameDeps(state.resolvedDeps, requestDeps);
  const refreshing =
    enabled &&
    state.data !== null &&
    refreshIndex !== state.resolvedRefreshIndex &&
    !sameDeps(state.resolvedDeps, requestDeps);

  return {
    data: enabled ? state.data : null,
    error: enabled ? state.error : null,
    loading,
    refreshing,
    refresh,
    setData,
  };
}

export function useRefreshControl(refreshing: boolean, onRefresh: () => void) {
  const theme = useTheme();
  return (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor={theme.colors.accent}
      colors={[theme.colors.accent]}
      progressBackgroundColor={theme.colors.surface}
    />
  );
}
