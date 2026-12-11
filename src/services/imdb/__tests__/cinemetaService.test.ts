import {
  fetchImdbRating,
  normalizeImdbRating,
  parseImdbApiDevRating,
  parseJsonLdRating,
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

describe('cadeia de fallback do IMDb', () => {
  function htmlResponse(html: string, ok = true): Response {
    return { ok, text: async () => html } as Response;
  }

  it('usa o JSON-LD da página do IMDb quando o Cinemeta não traz nota', async () => {
    const calls: string[] = [];
    const fetchImpl = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes('v3-cinemeta')) return jsonResponse({ meta: { imdbRating: 'N/A' } });
      if (url.includes('suggestion')) return jsonResponse({ d: [{ id: 'tt0133093' }] });
      if (url.includes('imdb.com/title')) {
        return htmlResponse(
          `<html><script type="application/ld+json">{"@type":"Movie","aggregateRating":{"ratingValue":8.7}}</script></html>`
        );
      }
      return jsonResponse({}, false);
    }) as unknown as typeof fetch;

    await expect(fetchImdbRating('tt0133093', 'movie', { fetchImpl })).resolves.toBe(8.7);
    expect(calls.some((url) => url.includes('imdb.com/title/tt0133093'))).toBe(true);
  });

  it('usa o api.imdbapi.dev como última fonte', async () => {
    const calls: string[] = [];
    const fetchImpl = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes('api.imdbapi.dev')) {
        return jsonResponse({ id: 'tt0133093', rating: { aggregateRating: 9.1 } });
      }
      return jsonResponse({}, false);
    }) as unknown as typeof fetch;

    await expect(fetchImdbRating('tt0133093', 'movie', { fetchImpl })).resolves.toBe(9.1);
    expect(calls.at(-1)).toContain('api.imdbapi.dev/titles/tt0133093');
  });

  it('mantém as notas de episódios mesmo quando a nota geral vem de outra fonte', async () => {
    const fetchImpl = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('v3-cinemeta')) {
        return jsonResponse({
          meta: { videos: [{ season: 1, episode: 2, rating: '8.4' }] },
        });
      }
      if (url.includes('suggestion')) {
        return jsonResponse({ d: [{ id: 'tt0903747', rating: 9.5 }] });
      }
      return jsonResponse({}, false);
    }) as unknown as typeof fetch;

    await expect(fetchImdbRating('tt0903747', 'series', { fetchImpl })).resolves.toBe(9.5);
  });
});

describe('parseJsonLdRating', () => {
  it('encontra ratingValue em blocos JSON-LD válidos', () => {
    const html = `
      <script type="application/ld+json">{"@type":"TVSeries"}</script>
      <script type="application/ld+json">
        {"@type":"TVSeries","aggregateRating":{"@type":"AggregateRating","ratingValue":"9.5","ratingCount":2000}}
      </script>`;
    expect(parseJsonLdRating(html)).toBe(9.5);
  });

  it('ignora blocos inválidos e usa o regex como último recurso', () => {
    const html = `{ "ratingValue": 8.1 }`;
    expect(parseJsonLdRating(html)).toBe(8.1);
  });

  it('retorna null sem nota confiável', () => {
    expect(parseJsonLdRating('')).toBeNull();
    expect(parseJsonLdRating('<html><body>Sem nota</body></html>')).toBeNull();
    expect(parseJsonLdRating(`{"ratingValue":"N/A"}`)).toBeNull();
  });
});

describe('parseImdbApiDevRating', () => {
  it('aceita rating numérico, textual e aninhado', () => {
    expect(parseImdbApiDevRating({ rating: 8.8 })).toBe(8.8);
    expect(parseImdbApiDevRating({ rating: '9.1' })).toBe(9.1);
    expect(parseImdbApiDevRating({ rating: { aggregateRating: 7.4 } })).toBe(7.4);
    expect(parseImdbApiDevRating({ rating: { value: 6.2 } })).toBe(6.2);
  });

  it('retorna null para respostas inesperadas', () => {
    expect(parseImdbApiDevRating(null)).toBeNull();
    expect(parseImdbApiDevRating('8.8')).toBeNull();
    expect(parseImdbApiDevRating({ rating: { aggregateRating: 0 } })).toBeNull();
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
