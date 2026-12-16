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

function clientWith(
  db: NodeTestDatabase,
  fetchImpl: FetchMock,
  envApiKey: string | null = 'env-key',
  proxyUrl: string | null = null
) {
  return createTmdbClient(db, {
    fetchImpl: fetchImpl as unknown as typeof fetch,
    envApiKey,
    proxyUrl,
  });
}

describe('cliente TMDB', () => {
  let db: NodeTestDatabase;

  beforeEach(async () => {
    db = await createMigratedDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('informa ausência de conexão sem quebrar o aplicativo', async () => {
    const fetchImpl = createFetchMock(() => jsonResponse({}));
    const client = clientWith(db, fetchImpl, null, null);

    expect(await client.hasTmdbAccess()).toBe(false);
    expect(await client.connectionMode()).toBe('none');
    await expect(client.search('matrix', 'movie')).rejects.toMatchObject({
      kind: 'no-key',
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('usa o proxy público por padrão quando não há chave pessoal', async () => {
    const fetchImpl = createFetchMock((url) => {
      expect(url.origin).toBe('https://proxy.epilog.test');
      expect(url.pathname).toBe('/3/search/movie');
      expect(url.searchParams.get('api_key')).toBeNull();
      expect(url.searchParams.get('language')).toBe('pt-BR');
      expect(url.searchParams.get('query')).toBe('matrix');
      return jsonResponse({
        page: 1,
        total_results: 1,
        results: [{ id: 603, title: 'Matrix', popularity: 10 }],
      });
    });

    const client = clientWith(db, fetchImpl, null, 'https://proxy.epilog.test/');
    expect(await client.connectionMode()).toBe('proxy');
    expect(await client.hasTmdbAccess()).toBe(true);

    const results = await client.search('matrix', 'movie');
    expect(results[0]).toMatchObject({ tmdbId: 603, title: 'Matrix' });
  });

  it('prioriza a chave pessoal sobre o proxy', async () => {
    await setSetting(db, SETTINGS_KEYS.tmdbApiKey, 'chave-pessoal');
    const fetchImpl = createFetchMock((url) => {
      expect(url.origin).toBe('https://api.themoviedb.org');
      expect(url.pathname).toBe('/3/search/tv');
      expect(url.searchParams.get('api_key')).toBe('chave-pessoal');
      return jsonResponse({ page: 1, total_results: 0, results: [] });
    });

    const client = clientWith(db, fetchImpl, null, 'https://proxy.epilog.test');
    expect(await client.connectionMode()).toBe('direct');
    await client.search('x', 'series');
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
    expect(await clientWith(db, fetchImpl).hasTmdbAccess()).toBe(true);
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

  it('solicita external_ids e mapeia o imdb_id do TMDB', async () => {
    const fetchImpl = createFetchMock((url) => {
      expect(url.searchParams.get('append_to_response')).toBe(
        'external_ids,watch/providers'
      );
      return jsonResponse({
        id: 603,
        title: 'Matrix',
        overview: 'Um hacker descobre a verdade.',
        external_ids: { imdb_id: 'tt0133093' },
      });
    });

    const details = await clientWith(db, fetchImpl).getMovieDetails(603);
    expect(details.imdbId).toBe('tt0133093');
    expect(details.watchProviders).toBeNull();
  });

  it('mapeia provedores do Brasil por categoria e ignora outras regiões', async () => {
    const fetchImpl = createFetchMock(() =>
      jsonResponse({
        id: 603,
        title: 'Matrix',
        overview: 'Um hacker descobre a verdade.',
        'watch/providers': {
          results: {
            US: {
              link: 'https://www.themoviedb.org/movie/603/watch?locale=US',
              flatrate: [{ provider_id: 999, provider_name: 'Fora do BR' }],
            },
            BR: {
              link: 'https://www.themoviedb.org/movie/603/watch?locale=BR',
              flatrate: [
                { provider_id: 8, provider_name: 'Netflix', logo_path: '/netflix.jpg' },
              ],
              rent: [{ provider_id: 2, provider_name: 'Apple TV' }],
              buy: [{ provider_id: 7, provider_name: 'Google Play' }],
            },
          },
        },
      })
    );

    const details = await clientWith(db, fetchImpl).getMovieDetails(603);
    expect(details.watchProviders).toEqual({
      region: 'BR',
      link: 'https://www.themoviedb.org/movie/603/watch?locale=BR',
      flatrate: [{ providerId: 8, providerName: 'Netflix', logoPath: '/netflix.jpg' }],
      rent: [{ providerId: 2, providerName: 'Apple TV', logoPath: null }],
      buy: [{ providerId: 7, providerName: 'Google Play', logoPath: null }],
    });
  });

  it('carrega recomendações de filmes e séries pelo endpoint correto', async () => {
    const fetchImpl = createFetchMock((url) => {
      if (url.pathname === '/3/movie/603/recommendations') {
        return jsonResponse({
          page: 1,
          total_results: 1,
          results: [
            {
              id: 550,
              title: 'Clube da Luta',
              original_title: 'Fight Club',
              poster_path: '/fight-club.jpg',
              release_date: '1999-10-15',
              popularity: 20,
            },
          ],
        });
      }
      if (url.pathname === '/3/tv/1396/recommendations') {
        return jsonResponse({
          page: 1,
          total_results: 1,
          results: [
            {
              id: 60059,
              name: 'Better Call Saul',
              original_name: 'Better Call Saul',
              first_air_date: '2015-02-08',
            },
          ],
        });
      }
      return jsonResponse({ page: 1, total_results: 0, results: [] });
    });

    const client = clientWith(db, fetchImpl);
    const movies = await client.getRecommendations(603, 'movie');
    expect(movies[0]).toMatchObject({
      tmdbId: 550,
      mediaType: 'movie',
      title: 'Clube da Luta',
      originalTitle: 'Fight Club',
      releaseYear: 1999,
      posterPath: '/fight-club.jpg',
    });

    const series = await client.getRecommendations(1396, 'series');
    expect(series[0]).toMatchObject({
      tmdbId: 60059,
      mediaType: 'series',
      title: 'Better Call Saul',
      releaseYear: 2015,
    });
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
    expect(bundle.seasonSummaries.map((season) => season.seasonNumber)).toEqual([0, 1, 2, 3]);
    expect(bundle.seasonSummaries[3]).toMatchObject({
      seasonNumber: 3,
      name: 'Temporada vazia',
      episodeCount: 0,
    });
  });

  it('carrega episódios de uma temporada e reaproveita o cache da sessão', async () => {
    let calls = 0;
    const fetchImpl = createFetchMock((url) => {
      calls += 1;
      expect(url.pathname).toBe('/3/tv/1396/season/1');
      expect(url.searchParams.get('language')).toBe('pt-BR');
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
            name: '   ',
            overview: '',
            air_date: null,
            runtime: null,
            still_path: null,
          },
        ],
      });
    });

    const client = clientWith(db, fetchImpl);
    const first = await client.getTmdbSeasonDetails(1396, 1);
    const second = await client.getTmdbSeasonDetails(1396, 1);

    expect(calls).toBe(1);
    expect(second).toBe(first);
    expect(first).toMatchObject({
      seasonNumber: 1,
      name: 'Temporada 1',
      overview: 'Primeira temporada',
    });
    expect(first.episodes).toHaveLength(2);
    expect(first.episodes[0]).toMatchObject({
      episodeNumber: 1,
      tmdbId: 10,
      name: 'Piloto',
      overview: 'Começo',
      airDate: '2008-01-20',
      runtime: 58,
      stillPath: '/still1.jpg',
    });
    expect(first.episodes[1]).toMatchObject({
      episodeNumber: 2,
      tmdbId: 11,
      name: null,
      overview: null,
      airDate: null,
      runtime: null,
      stillPath: null,
    });
  });

  it('busca a sinopse da temporada no idioma original quando vazia', async () => {
    const languages: string[] = [];
    const fetchImpl = createFetchMock((url) => {
      const language = url.searchParams.get('language') ?? '';
      languages.push(language);
      if (language === 'pt-BR') {
        return jsonResponse({
          season_number: 2,
          name: 'Temporada 2',
          overview: '   ',
          episodes: [],
        });
      }
      return jsonResponse({
        season_number: 2,
        name: 'Season 2',
        overview: 'Second season',
        episodes: [],
      });
    });

    const season = await clientWith(db, fetchImpl).getTmdbSeasonDetails(1396, 2);
    expect(languages).toEqual(['pt-BR', 'en-US']);
    expect(season.name).toBe('Temporada 2');
    expect(season.overview).toBe('Second season');
    expect(season.episodes).toEqual([]);
  });

  it('remove do cache temporadas que falharam para permitir nova tentativa', async () => {
    let calls = 0;
    const fetchImpl = createFetchMock(() => {
      calls += 1;
      if (calls === 1) return jsonResponse({}, 500);
      return jsonResponse({
        season_number: 3,
        name: 'Temporada 3',
        overview: 'Temporada final',
        episodes: [
          {
            id: 30,
            episode_number: 1,
            name: 'Retorno',
            air_date: '2010-01-01',
            runtime: 45,
            still_path: null,
          },
        ],
      });
    });

    const client = clientWith(db, fetchImpl);
    await expect(client.getTmdbSeasonDetails(1396, 3)).rejects.toMatchObject({
      kind: 'http',
      status: 500,
    });
    const retry = await client.getTmdbSeasonDetails(1396, 3);
    expect(retry.episodes).toHaveLength(1);
    expect(calls).toBe(2);
  });

  it('testa a conexão usando uma rota permitida pelo proxy', async () => {
    const fetchImpl = createFetchMock((url) => {
      expect(url.origin).toBe('https://proxy.epilog.test');
      expect(url.pathname).toBe('/3/trending/all/day');
      expect(url.searchParams.get('api_key')).toBeNull();
      return jsonResponse({ results: [] });
    });
    await expect(
      clientWith(db, fetchImpl, null, 'https://proxy.epilog.test').testConnection()
    ).resolves.toBeUndefined();
  });

  it('valida a chave pessoal na API direta do TMDB', async () => {
    const fetchImpl = createFetchMock((url) => {
      expect(url.origin).toBe('https://api.themoviedb.org');
      expect(url.pathname).toBe('/3/trending/all/day');
      expect(url.searchParams.get('api_key')).toBe('env-key');
      return jsonResponse({ results: [] });
    });
    await expect(clientWith(db, fetchImpl).testConnection()).resolves.toBeUndefined();
  });

  it('descreve erros em português para a interface', () => {
    expect(describeTmdbError(new TmdbError('x', 'no-key'))).toMatch(/conexão/i);
    expect(describeTmdbError(new TmdbError('x', 'rate-limit'))).toMatch(/aguarde/i);
    expect(describeTmdbError(new TmdbError('x', 'network'))).toMatch(/conexão/i);
    expect(describeTmdbError(new Error('qualquer'))).toMatch(/não foi possível/i);
  });
});
