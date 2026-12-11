import {
  createMediaItem,
  getMediaItem,
  listMediaMissingImdbRating,
} from '@/database/repositories/mediaRepository';
import { getSeriesEpisodes } from '@/database/repositories/seriesRepository';
import { createMigratedDatabase } from '@/database/__tests__/support/nodeDatabase';
import type { NodeTestDatabase } from '@/database/__tests__/support/nodeDatabase';
import { refreshMediaImdb } from '@/services/imdb/refresh';
import type { TmdbImdbSource } from '@/services/imdb/refresh';
import type { TmdbMediaDetails } from '@/services/tmdb/types';

function jsonResponse(body: unknown, ok = true): Response {
  return {
    ok,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

function movieDetails(overrides: Partial<TmdbMediaDetails> = {}): TmdbMediaDetails {
  return {
    tmdbId: 603,
    mediaType: 'movie',
    title: 'Matrix',
    originalTitle: 'The Matrix',
    overview: 'Um hacker descobre a verdade.',
    posterPath: '/matrix.jpg',
    releaseYear: 1999,
    genres: ['Ação', 'Ficção científica'],
    runtime: 136,
    productionStatus: 'Released',
    totalSeasons: null,
    imdbId: 'tt0133093',
    watchProviders: {
      region: 'BR',
      link: 'https://www.themoviedb.org/movie/603/watch',
      flatrate: [],
      rent: [],
      buy: [],
    },
    ...overrides,
  };
}

function seriesDetails(overrides: Partial<TmdbMediaDetails> = {}): TmdbMediaDetails {
  return {
    tmdbId: 1396,
    mediaType: 'series',
    title: 'Breaking Bad',
    originalTitle: 'Breaking Bad',
    overview: 'Um professor de química vira fabricante de metanfetamina.',
    posterPath: '/bb.jpg',
    releaseYear: 2008,
    genres: ['Drama'],
    runtime: 47,
    productionStatus: 'Ended',
    totalSeasons: 5,
    imdbId: 'tt0903747',
    watchProviders: null,
    ...overrides,
  };
}

function fakeClient(
  details: TmdbMediaDetails | Error
): TmdbImdbSource & { getMovieDetails: jest.Mock; getSeriesDetails: jest.Mock } {
  const resolve = async () => {
    if (details instanceof Error) throw details;
    return details;
  };
  return {
    getMovieDetails: jest.fn(resolve),
    getSeriesDetails: jest.fn(resolve),
  };
}

describe('refreshMediaImdb', () => {
  let db: NodeTestDatabase;

  beforeEach(async () => {
    db = await createMigratedDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('descobre o imdb_id no TMDB, grava a nota e os provedores do filme', async () => {
    const id = await createMediaItem(db, {
      tmdbId: 603,
      mediaType: 'movie',
      title: 'Matrix',
    });
    const client = fakeClient(movieDetails());
    const fetchImpl = jest.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toContain('/meta/movie/tt0133093.json');
      return jsonResponse({ meta: { imdbRating: '8.7' } });
    }) as unknown as typeof fetch;

    const result = await refreshMediaImdb({
      db,
      client,
      item: { id, mediaType: 'movie', tmdbId: 603, imdbId: null },
      fetchImpl,
    });

    expect(client.getMovieDetails).toHaveBeenCalledWith(603);
    expect(result).toMatchObject({
      attempted: true,
      imdbId: 'tt0133093',
      imdbRating: 8.7,
      episodesUpdated: 0,
    });

    const saved = await getMediaItem(db, id);
    expect(saved?.imdbId).toBe('tt0133093');
    expect(saved?.imdbRating).toBe(8.7);
    expect(saved?.watchProviders?.region).toBe('BR');
    // O preenchimento silencioso não marca os metadados como atualizados.
    expect(saved?.metadataUpdatedAt).toBeNull();
  });

  it('preenche a nota dos episódios ao atualizar uma série', async () => {
    const id = await createMediaItem(db, {
      tmdbId: 1396,
      mediaType: 'series',
      title: 'Breaking Bad',
      seasons: [
        {
          seasonNumber: 1,
          episodes: [
            { episodeNumber: 1, name: 'Piloto' },
            { episodeNumber: 2, name: 'Gato no Saco' },
          ],
        },
      ],
    });
    const client = fakeClient(seriesDetails());
    const fetchImpl = jest.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toContain('/meta/series/tt0903747.json');
      return jsonResponse({
        meta: {
          imdbRating: '9.5',
          videos: [
            { season: 1, episode: 1, rating: '9.0' },
            { season: 1, episode: 2, rating: '8.7' },
          ],
        },
      });
    }) as unknown as typeof fetch;

    const result = await refreshMediaImdb({
      db,
      client,
      item: { id, mediaType: 'series', tmdbId: 1396, imdbId: null },
      fetchImpl,
    });

    expect(client.getSeriesDetails).toHaveBeenCalledWith(1396);
    expect(result.imdbRating).toBe(9.5);
    expect(result.episodesUpdated).toBe(2);

    const saved = await getMediaItem(db, id);
    expect(saved?.imdbId).toBe('tt0903747');
    expect(saved?.imdbRating).toBe(9.5);

    const episodes = await getSeriesEpisodes(db, id);
    expect(episodes.map((episode) => episode.imdbRating)).toEqual([9, 8.7]);
  });

  it('não consulta nada quando não há tmdb_id nem imdb_id', async () => {
    const id = await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Cadastro manual',
      isManual: true,
    });
    const client = fakeClient(movieDetails());
    const fetchImpl = jest.fn() as unknown as typeof fetch;

    const result = await refreshMediaImdb({
      db,
      client,
      item: { id, mediaType: 'movie', tmdbId: null, imdbId: null },
      fetchImpl,
    });

    expect(result).toEqual({
      attempted: false,
      imdbId: null,
      imdbRating: null,
      episodesUpdated: 0,
    });
    expect(client.getMovieDetails).not.toHaveBeenCalled();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('usa o imdb_id já salvo quando o título não tem tmdb_id', async () => {
    const id = await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Filme antigo',
      imdbId: 'tt0133093',
    });
    const client = fakeClient(movieDetails());
    const fetchImpl = jest.fn(async () =>
      jsonResponse({ meta: { imdbRating: '8.7' } })
    ) as unknown as typeof fetch;

    const result = await refreshMediaImdb({
      db,
      client,
      item: { id, mediaType: 'movie', tmdbId: null, imdbId: 'tt0133093' },
      fetchImpl,
    });

    expect(client.getMovieDetails).not.toHaveBeenCalled();
    expect(result.imdbRating).toBe(8.7);
    await expect(getMediaItem(db, id)).resolves.toMatchObject({ imdbRating: 8.7 });
  });
});

describe('listMediaMissingImdbRating', () => {
  let db: NodeTestDatabase;

  beforeEach(async () => {
    db = await createMigratedDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('lista apenas títulos consultáveis e sem nota', async () => {
    const movieId = await createMediaItem(db, {
      tmdbId: 603,
      mediaType: 'movie',
      title: 'Matrix',
    });
    await createMediaItem(db, {
      tmdbId: 1396,
      mediaType: 'series',
      title: 'Breaking Bad',
      imdbRating: 9.5,
    });
    await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Cadastro manual',
      isManual: true,
    });

    const candidates = await listMediaMissingImdbRating(db);
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({
      id: movieId,
      mediaType: 'movie',
      title: 'Matrix',
      tmdbId: 603,
      imdbId: null,
    });
  });
});
