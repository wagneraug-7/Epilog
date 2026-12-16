import {
  runImdbBatchSync,
  type ImdbBatchCandidate,
} from '@/features/settings/imdbBatchSync';

function candidate(id: number, imdbId: string | null): ImdbBatchCandidate {
  return { id, mediaType: 'movie', tmdbId: id * 10, imdbId };
}

describe('sincronização em lote do IMDb', () => {
  it('enfileira todos os títulos quando o TMDB está acessível', async () => {
    const refreshed: number[] = [];
    const result = await runImdbBatchSync({
      client: { hasTmdbAccess: async () => true },
      items: [candidate(1, null), candidate(2, 'tt2')],
      refresh: async (item) => {
        refreshed.push(item.id);
        return { imdbRating: item.id === 1 ? 8.1 : null };
      },
    });

    expect(refreshed).toEqual([1, 2]);
    expect(result).toEqual({ updated: 1, withoutRating: 1, waitingForConnection: 0 });
  });

  it('sem conexão, sincroniza apenas títulos com IMDb salvo', async () => {
    const refreshed: number[] = [];
    const result = await runImdbBatchSync({
      client: { hasTmdbAccess: async () => false },
      items: [candidate(1, null), candidate(2, 'tt2'), candidate(3, null)],
      refresh: async (item) => {
        refreshed.push(item.id);
        return { imdbRating: 7.5 };
      },
    });

    expect(refreshed).toEqual([2]);
    expect(result).toEqual({ updated: 1, withoutRating: 0, waitingForConnection: 2 });
  });

  it('conta falhas individuais sem interromper o lote', async () => {
    const result = await runImdbBatchSync({
      client: { hasTmdbAccess: async () => true },
      items: [candidate(1, null), candidate(2, null), candidate(3, null)],
      refresh: async (item) => {
        if (item.id === 2) throw new Error('falha simulada');
        return { imdbRating: item.id === 1 ? 9 : null };
      },
    });

    expect(result).toEqual({ updated: 1, withoutRating: 2, waitingForConnection: 0 });
  });

  it('trata a falha do verificador de conexão como ausência de acesso', async () => {
    const result = await runImdbBatchSync({
      client: {
        hasTmdbAccess: async () => {
          throw new Error('banco indisponível');
        },
      },
      items: [candidate(1, null), candidate(2, 'tt2')],
      refresh: async () => ({ imdbRating: 8 }),
    });

    expect(result).toEqual({ updated: 1, withoutRating: 0, waitingForConnection: 1 });
  });

  it('reporta o progresso do lote', async () => {
    const progress: [number, number][] = [];
    await runImdbBatchSync({
      client: { hasTmdbAccess: async () => true },
      items: [candidate(1, null), candidate(2, null)],
      refresh: async () => ({ imdbRating: 8 }),
      onProgress: (done, total) => progress.push([done, total]),
    });

    expect(progress).toEqual([
      [0, 2],
      [1, 2],
      [2, 2],
    ]);
  });
});
