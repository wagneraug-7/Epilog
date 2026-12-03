import { createTmdbClient, describeTmdbError, TmdbError } from '@/services/tmdb/client';
import { setSetting, SETTINGS_KEYS } from '@/database/repositories/settingsRepository';
import { createMigratedDatabase } from '@/database/__tests__/support/nodeDatabase';
import type { NodeTestDatabase } from '@/database/__tests__/support/nodeDatabase';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

type FetchMock = jest.Mock<Promise<Response>, [input: RequestInfo | URL, init?: RequestInit]>;

function createFetchMock(
  handler: (url: URL, init?: RequestInit) => Response | Promise<Response>
): FetchMock {
  return jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input.toString());
    return handler(url, init);
  });
}

function clientWith(db: NodeTestDatabase, fetchImpl: FetchMock, envApiKey: string | null = 'env-key') {
  return createTmdbClient(db, { fetchImpl: fetchImpl as unknown as typeof fetch, envApiKey });
}

describe('cliente TMDB', () => {
  let db: NodeTestDatabase;

  beforeEach(async () => {
    db = await createMigratedDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('informa ausência de chave sem quebrar o aplicativo', async () => {
    const fetchImpl = createFetchMock(() => jsonResponse({}));
    const client = clientWith(db, fetchImpl, null);

    expect(await client.hasApiKey()).toBe(false);
    await expect(client.search('matrix', 'movie')).rejects.toMatchObject({
      kind: 'no-key',
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('pesquisa filmes com idioma pt-BR e mapeia resultados', async () => {
    const fetchImpl = createFetchMock((url) => {
      expect(url.searchParams.get('api_key')).toBe('env-key');
      expect(url.searchParams.get('language')).toBe('pt-BR');
      expect(url.searchParams.get('query')).toBe('matrix');
      return jsonResponse({
        page: 1,
        total_results: 1,
        results: [
          {
            id: 603,
            title: 'Matrix',
            original_title: 'The Matrix',
            overview: 'Um hacker descobre a verdade.',
            poster_path: '/poster.jpg',
            release_date: '1999-03-31',
            popularity: 50,
          },
          {
            id: 604,
            original_title: 'Sem título traduzido',
            popularity: 10,
          },
        ],
      });
    });

    const results = await clientWith(db, fetchImpl).search('matrix', 'movie');
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      tmdbId: 603,
      mediaType: 'movie',
      title: 'Matrix',
      originalTitle: 'The Matrix',
      posterPath: '/poster.jpg',
      releaseYear: 1999,
    });
    expect(results[1]?.title).toBe('Sem título traduzido');
  });

  it('pesquisa filmes e séries juntos e ordena por popularidade', async () => {
    const fetchImpl = createFetchMock((url) => {
      if (url.pathname.endsWith('/search/movie')) {
        return jsonResponse({
          page: 1,
          total_results: 1,
          results: [
            {
              id: 1,
              title: 'Filme',
              overview: '',
              poster_path: null,
              release_date: '2020-01-01',
              popularity: 5,
            },
          ],
        });
      }
      return jsonResponse({
        page: 1,
        total_results: 1,
        results: [
          {
            id: 2,
            name: 'Série',
            original_name: 'Serie',
            overview: 'Sinopse',
            poster_path: '/s.jpg',
            first_air_date: '2021-05-05',
            popularity: 90,
          },
        ],
      });
    });

    const results = await clientWith(db, fetchImpl).search('teste', 'all');
    expect(results.map((item) => item.mediaType)).toEqual(['series', 'movie']);
    expect(results[0]?.releaseYear).toBe(2021);
  });

  it('traduz erros HTTP do TMDB', async () => {
    const unauthorized = createFetchMock(() => jsonResponse({}, 401));
    await expect(clientWith(db, unauthorized).search('x', 'movie')).rejects.toMatchObject({
      kind: 'invalid-key',
    });

    const limited = createFetchMock(() => jsonResponse({}, 429));
    await expect(clientWith(db, limited).search('x', 'movie')).rejects.toMatchObject({
      kind: 'rate-limit',
    });

    const notFound = createFetchMock(() => jsonResponse({}, 404));
    await expect(clientWith(db, notFound).getMovieDetails(1)).rejects.toMatchObject({
      kind: 'not-found',
    });

    const serverError = createFetchMock(() => jsonResponse({}, 500));
    await expect(clientWith(db, serverError).search('x', 'movie')).rejects.toMatchObject({
      kind: 'http',
      status: 500,
    });
  });

  it('trata falha de rede e timeout como erro de conexão', async () => {
    const fetchImpl = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as FetchMock;

    await expect(clientWith(db, fetchImpl).search('x', 'movie')).rejects.toMatchObject({
      kind: 'network',
    });
  });

  it('usa a chave salva nas configurações com prioridade sobre a do ambiente', async () => {
    await setSetting(db, SETTINGS_KEYS.tmdbApiKey, 'chave-salva');
    let receivedKey: string | null = null;
    const fetchImpl = createFetchMock((url) => {
      receivedKey = url.searchParams.get('api_key');
      return jsonResponse({ page: 1, total_results: 0, results: [] });
    });

    await clientWith(db, fetchImpl).search('x', 'movie');
    expect(receivedKey).toBe('chave-salva');
    expect(await clientWith(db, fetchImpl).hasApiKey()).toBe(true);
  });

  it('completa dados ausentes com o idioma original', async () => {
    const languages: string[] = [];
    const fetchImpl = createFetchMock((url) => {
      const language = url.searchParams.get('language');
      languages.push(language ?? '');
      if (language === 'pt-BR') {
        return jsonResponse({ id: 603, genres: [{ id: 1, name: 'Ação' }], runtime: 136 });
      }
      return jsonResponse({
        id: 603,
        title: 'The Matrix',
        original_title: 'The Matrix',
        overview: 'A computer hacker learns the truth.',
        poster_path: '/matrix.jpg',
        release_date: '1999-03-31',
        genres: [{ id: 1, name: 'Action' }],
      });
    });

    const details = await clientWith(db, fetchImpl).getMovieDetails(603);
    expect(languages).toEqual(['pt-BR', 'en-US']);
    expect(details.title).toBe('The Matrix');
    expect(details.overview).toBe('A computer hacker learns the truth.');
    expect(details.releaseYear).toBe(1999);
    expect(details.genres).toEqual(['Ação']);
  });

  it('carrega temporadas de séries incluindo especiais e tolera temporada indisponível', async () => {
    const fetchImpl = createFetchMock((url) => {
      if (url.pathname === '/3/tv/1396') {
        return jsonResponse({
          id: 1396,
          name: 'Breaking Bad',
          original_name: 'Breaking Bad',
          overview: 'Um professor de química.',
          poster_path: '/bb.jpg',
          first_air_date: '2008-01-20',
          genres: [{ id: 18, name: 'Drama' }],
          episode_run_time: [45],
          status: 'Ended',
          number_of_seasons: 2,
          seasons: [
            { id: 1, season_number: 0, episode_count: 2, name: 'Especiais' },
            { id: 2, season_number: 1, episode_count: 2, name: 'Temporada 1' },
            { id: 3, season_number: 2, episode_count: 1, name: 'Temporada 2' },
            { id: 4, season_number: 3, episode_count: 0, name: 'Temporada vazia' },
          ],
        });
      }
      if (url.pathname === '/3/tv/1396/season/0') {
        return jsonResponse({
          id: 1,
          season_number: 0,
          name: 'Especiais',
          overview: 'Conteúdo extra',
          episodes: [
            {
              id: 5,
              episode_number: 1,
              name: 'Bastidores',
              overview: '',
              air_date: '2009-02-20',
              runtime: 22,
              still_path: '/special.jpg',
            },
            {
              id: 6,
              episode_number: 2,
              name: 'Entrevista',
              overview: '',
              air_date: '2009-03-01',
              runtime: 18,
              still_path: null,
            },
          ],
        });
      }
      if (url.pathname === '/3/tv/1396/season/1') {
        return jsonResponse({
          season_number: 1,
          name: 'Temporada 1',
          overview: 'Primeira temporada',
          episodes: [
            {
              id: 10,
              episode_number: 1,
              name: 'Piloto',
              overview: 'Começo',
              air_date: '2008-01-20',
              runtime: 58,
              still_path: '/still1.jpg',
            },
            {
              id: 11,
              episode_number: 2,
              name: 'Gato no saco',
              overview: '',
              air_date: '2008-01-27',
              runtime: 48,
              still_path: null,
            },
          ],
        });
      }
      return jsonResponse({}, 404);
    });

    const bundle = await clientWith(db, fetchImpl).getSeriesBundle(1396);
    expect(bundle.media).toMatchObject({
      tmdbId: 1396,
      mediaType: 'series',
      title: 'Breaking Bad',
      releaseYear: 2008,
      productionStatus: 'Ended',
      totalSeasons: 2,
    });
    // Temporada 0 vem primeiro (ordenação numérica) e a temporada vazia é ignorada.
    expect(bundle.seasons.map((season) => season.seasonNumber)).toEqual([0, 1]);
    expect(bundle.seasons[0]?.episodes).toHaveLength(2);
    expect(bundle.seasons[0]?.episodes[0]).toMatchObject({
      episodeNumber: 1,
      tmdbId: 5,
      name: 'Bastidores',
      runtime: 22,
      stillPath: '/special.jpg',
    });
    expect(bundle.seasons[1]?.episodes).toHaveLength(2);
    expect(bundle.seasons[1]?.episodes[0]).toMatchObject({
      episodeNumber: 1,
      tmdbId: 10,
      name: 'Piloto',
      runtime: 58,
    });
    expect(bundle.warnings).toHaveLength(1);
    expect(bundle.warnings[0]).toMatch(/temporada 2/i);
  });

  it('valida a chave consultando a configuração do TMDB', async () => {
    const fetchImpl = createFetchMock((url) => {
      expect(url.pathname).toBe('/3/configuration');
      return jsonResponse({ images: {} });
    });
    await expect(clientWith(db, fetchImpl).testApiKey()).resolves.toBeUndefined();
  });

  it('descreve erros em português para a interface', () => {
    expect(describeTmdbError(new TmdbError('x', 'no-key'))).toMatch(/chave/i);
    expect(describeTmdbError(new TmdbError('x', 'rate-limit'))).toMatch(/aguarde/i);
    expect(describeTmdbError(new TmdbError('x', 'network'))).toMatch(/conexão/i);
    expect(describeTmdbError(new Error('qualquer'))).toMatch(/não foi possível/i);
  });
});
