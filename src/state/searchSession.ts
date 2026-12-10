type Listener = () => void;

const listeners = new Set<Listener>();

/**
 * Pede que a aba de Pesquisa limpe o termo e os resultados.
 *
 * É disparado apenas ao navegar para outra aba da barra inferior. Abrir um
 * filme/série a partir da busca (fora das abas) preserva termo e resultados.
 */
export function requestSearchReset(): void {
  for (const listener of listeners) listener();
}

export function subscribeSearchReset(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
