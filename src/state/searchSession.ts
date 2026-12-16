type Listener = () => void;

const listeners = new Set<Listener>();

export function requestSearchReset(): void {
  for (const listener of listeners) listener();
}

export function subscribeSearchReset(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
