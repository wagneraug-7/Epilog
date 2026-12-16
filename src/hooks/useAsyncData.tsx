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
  resolvedDeps: readonly unknown[] | null;
  resolvedRefreshIndex: number;
}

export interface AsyncDataResult<T> {
  data: T | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: () => void;
  setData: (data: T) => void;
}

function sameDeps(a: readonly unknown[] | null, b: readonly unknown[]): boolean {
  if (!a || a.length !== b.length) return false;
  return a.every((value, index) => Object.is(value, b[index]));
}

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

  const appliedDepsRef = useRef<readonly unknown[] | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!enabled) {
      appliedDepsRef.current = null;
      requestIdRef.current += 1;
      return;
    }

    const effectDeps = [...deps, libraryVersion, refreshIndex, enabled, trackLibrary];
    if (appliedDepsRef.current && sameDeps(appliedDepsRef.current, effectDeps)) return;
    appliedDepsRef.current = effectDeps;

    requestIdRef.current += 1;
    const requestId = requestIdRef.current;

    loaderRef
      .current()
      .then((data) => {
        if (requestIdRef.current !== requestId) return;
        setState({ data, error: null, resolvedDeps: effectDeps, resolvedRefreshIndex: refreshIndex });
      })
      .catch((error: unknown) => {
        if (requestIdRef.current !== requestId) return;
        setState((previous) => ({
          data: previous.data,
          error: toErrorMessage(error),
          resolvedDeps: effectDeps,
          resolvedRefreshIndex: refreshIndex,
        }));
      });
  });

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
