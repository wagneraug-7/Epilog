import { useSyncExternalStore } from 'react';

let version = 0;
const listeners = new Set<() => void>();

/** Marca que a biblioteca mudou; telas abertas recarregam seus dados. */
export function bumpLibraryVersion(): void {
  version += 1;
  for (const listener of listeners) listener();
}

export function getLibraryVersion(): number {
  return version;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useLibraryVersion(): number {
  return useSyncExternalStore(subscribe, getLibraryVersion, getLibraryVersion);
}
