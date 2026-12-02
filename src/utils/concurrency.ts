/**
 * Executa tarefas assíncronas com concorrência limitada, preservando a ordem
 * dos resultados. Usado ao carregar temporadas do TMDB sem abrir dezenas de
 * requisições simultâneas.
 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  const workers = Array.from(
    { length: Math.max(1, Math.min(limit, items.length)) },
    async () => {
      while (true) {
        const index = cursor++;
        if (index >= items.length) return;
        const item = items[index];
        if (item === undefined) return;
        results[index] = await task(item, index);
      }
    }
  );

  await Promise.all(workers);
  return results;
}
