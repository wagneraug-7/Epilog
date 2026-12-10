import {
  fetchImdbRating,
  normalizeImdbRating,
} from '@/services/imdb/cinemetaService';

function jsonResponse(body: unknown, ok = true): Response {
  return {
    ok,
    json: async () => body,
  } as Response;
}

describe('fetchImdbRating', () => {
  it('consulta o Cinemeta e devolve a nota arredondada', async () => {
    const calls: string[] = [];
    const fetchImpl = jest.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return jsonResponse({ meta: { imdbRating: '8.9' } });
    }) as unknown as typeof fetch;

    await expect(fetchImdbRating('tt0133093', 'movie', { fetchImpl })).resolves.toBe(
      8.9
    );
    expect(calls).toEqual([
      'https://v3-cinemeta.strem.io/meta/movie/tt0133093.json',
    ]);
  });

  it('usa o tipo series na URL', async () => {
    const fetchImpl = jest.fn(async () =>
      jsonResponse({ meta: { imdbRating: 9.2 } })
    ) as unknown as typeof fetch;

    await expect(
      fetchImdbRating('tt0903747', 'series', { fetchImpl })
    ).resolves.toBe(9.2);
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://v3-cinemeta.strem.io/meta/series/tt0903747.json',
      expect.objectContaining({ signal: expect.anything() })
    );
  });

  it('retorna null sem consultar quando o ID é ausente ou inválido', async () => {
    const fetchImpl = jest.fn() as unknown as typeof fetch;

    await expect(fetchImdbRating(null, 'movie', { fetchImpl })).resolves.toBeNull();
    await expect(
      fetchImdbRating('nm0000206', 'movie', { fetchImpl })
    ).resolves.toBeNull();
    await expect(fetchImdbRating('   ', 'movie', { fetchImpl })).resolves.toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('retorna null para nota ausente ou "N/A"', async () => {
    for (const body of [
      { meta: { imdbRating: 'N/A' } },
      { meta: {} },
      { meta: null },
      {},
    ]) {
      const fetchImpl = jest.fn(async () =>
        jsonResponse(body)
      ) as unknown as typeof fetch;
      await expect(
        fetchImdbRating('tt0133093', 'movie', { fetchImpl })
      ).resolves.toBeNull();
    }
  });

  it('retorna null quando a resposta HTTP não é ok', async () => {
    const fetchImpl = jest.fn(async () =>
      jsonResponse({ meta: { imdbRating: '8.9' } }, false)
    ) as unknown as typeof fetch;

    await expect(
      fetchImdbRating('tt0133093', 'movie', { fetchImpl })
    ).resolves.toBeNull();
  });

  it('falha silenciosamente em erro de rede', async () => {
    const fetchImpl = jest.fn(async () => {
      throw new Error('sem conexão');
    }) as unknown as typeof fetch;

    await expect(
      fetchImdbRating('tt0133093', 'movie', { fetchImpl })
    ).resolves.toBeNull();
  });

  it('aborta e retorna null ao estourar o timeout', async () => {
    jest.useFakeTimers();
    try {
      const fetchImpl = jest.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(new Error('aborted'))
            );
          })
      ) as unknown as typeof fetch;

      const promise = fetchImdbRating('tt0133093', 'movie', {
        fetchImpl,
        timeoutMs: 4_000,
      });
      await jest.advanceTimersByTimeAsync(4_000);
      await expect(promise).resolves.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('normalizeImdbRating', () => {
  it('arredonda para uma casa decimal e valida a faixa', () => {
    expect(normalizeImdbRating('8.94')).toBe(8.9);
    expect(normalizeImdbRating(7.05)).toBe(7.1);
    expect(normalizeImdbRating('10.0')).toBe(10);
    expect(normalizeImdbRating('0.1')).toBe(0.1);
    expect(normalizeImdbRating('0')).toBeNull();
    expect(normalizeImdbRating('10.5')).toBeNull();
    expect(normalizeImdbRating('N/A')).toBeNull();
    expect(normalizeImdbRating(null)).toBeNull();
  });
});
