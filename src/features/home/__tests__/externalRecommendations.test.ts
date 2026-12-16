import { createTmdbClient } from '@/services/tmdb/client';
import {
  getExternalRecommendationsEntry,
  saveExternalRecommendations,
} from '@/database/repositories/recommendationsRepository';
import { createMigratedDatabase } from '@/database/__tests__/support/nodeDatabase';
import type { NodeTestDatabase } from '@/database/__tests__/support/nodeDatabase';
import { loadExternalRecommendationSlider } from '@/features/home/externalRecommendations';
import type { MediaItemWithProgress } from '@/types/models';

const HOUR_MS = 60 * 60 * 1000;
const NOW = Date.parse('2024-06-10T12:00:00.000Z');

function makeItem(
  overrides: Partial<MediaItemWithProgress> = {}
): MediaItemWithProgress {
  return {
    id: 1,
    tmdbId: null,
    mediaType: 'movie',
    title: 'Título',
    originalTitle: null,
    overview: null,
    posterPath: null,
    releaseYear: 2000,
    genres: [],
    runtime: null,
    status: 'COMPLETED',
    productionStatus: null,
    totalSeasons: null,
    isManual: false,
    dateAdded: '2024-01-01T00:00:00.000Z',
    completedAt: '2024-02-01T00:00:00.000Z',
    lastActivityAt: '2024-02-01T00:00:00.000Z',
    lastWatchedAt: null,
    metadataUpdatedAt: null,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    episodeCount: 0,
    watchedEpisodeCount: 0,
    episodeAverageRating: null,
    ratedEpisodeCount: 0,
    userRating: null,
    notes: null,
    imdbId: null,
    imdbRating: null,
    watchProviders: null,
    rewatchCount: 0,
    ...overrides,
  };
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function recommendationsResponse(
  results: { id: number; title: string; poster_path?: string | null }[]
): Response {
  return jsonResponse({ page: 1, results, total_results: results.length });
}

async function seedCache(
  db: NodeTestDatabase,
  mediaType: 'movie' | 'tv',
  sourceTitle: string,
  payload: unknown,
  updatedAt: string
): Promise<void> {
  await saveExternalRecommendations(db, mediaType, sourceTitle, payload);
  await db.runAsync(
    `UPDATE external_recommendations_cache
        SET updated_at = ?
      WHERE media_type = ? AND source_title = ?`,
    [updatedAt, mediaType, sourceTitle]
  );
}

describe('sliders de recomendações externas', () => {
  let db: NodeTestDatabase;

  beforeEach(async () => {
    db = await createMigratedDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('consulta o TMDB, grava o cache e exclui títulos já salvos', async () => {
    const items = [
      makeItem({ id: 1, title: 'Matrix', tmdbId: 603, userRating: 8.5 }),
      makeItem({ id: 2, title: 'Já salvo', tmdbId: 550, status: 'PLANNED' }),
    ];
    const fetchImpl = jest.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe('/3/movie/603/recommendations');
      return recommendationsResponse([
        { id: 550, title: 'Já salvo' },
        { id: 27205, title: 'A origem' },
      ]);
    });

    const slider = await loadExternalRecommendationSlider({
      db,
      client: createTmdbClient(db, {
        fetchImpl: fetchImpl as unknown as typeof fetch,
        envApiKey: 'key',
      }),
      items,
      mediaType: 'movie',
      rotationSeed: 0,
      nowMs: NOW,
    });

    expect(slider).toMatchObject({ mediaType: 'movie', sourceTitle: 'Matrix' });
    expect(slider?.items.map((item) => item.tmdbId)).toEqual([27205]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const cached = await getExternalRecommendationsEntry<unknown[]>(
      db,
      'movie',
      'Matrix'
    );
    expect(cached).not.toBeNull();
    expect(cached?.payload).toHaveLength(2);
  });

  it('mapeia o tipo correto ao consultar recomendações de séries', async () => {
    const items = [
      makeItem({
        id: 1,
        title: 'Breaking Bad',
        mediaType: 'series',
        tmdbId: 1396,
        userRating: 9.5,
      }),
    ];
    const fetchImpl = jest.fn(async (input: RequestInfo | URL) => {
      expect(new URL(String(input)).pathname).toBe('/3/tv/1396/recommendations');
      return recommendationsResponse([{ id: 60059, title: 'Better Call Saul' }]);
    });

    const slider = await loadExternalRecommendationSlider({
      db,
      client: createTmdbClient(db, {
        fetchImpl: fetchImpl as unknown as typeof fetch,
        envApiKey: 'key',
      }),
      items,
      mediaType: 'series',
      rotationSeed: 0,
      nowMs: NOW,
    });

    expect(slider).toMatchObject({ mediaType: 'series', sourceTitle: 'Breaking Bad' });
    expect(slider?.items[0]).toMatchObject({
      tmdbId: 60059,
      mediaType: 'series',
      title: 'Better Call Saul',
    });
  });

  it('usa o cache fresco de 24h sem consultar a rede', async () => {
    const items = [makeItem({ title: 'Matrix', tmdbId: 603, userRating: 8.5 })];
    await seedCache(
      db,
      'movie',
      'Matrix',
      [
        {
          tmdbId: 27205,
          mediaType: 'movie',
          title: 'A origem',
          originalTitle: null,
          overview: null,
          posterPath: null,
          releaseYear: 2010,
          popularity: 10,
        },
      ],
      new Date(NOW - HOUR_MS).toISOString()
    );
    const fetchImpl = jest.fn(async () => {
      throw new Error('não deveria consultar a rede');
    });

    const slider = await loadExternalRecommendationSlider({
      db,
      client: createTmdbClient(db, {
        fetchImpl: fetchImpl as unknown as typeof fetch,
        envApiKey: 'key',
      }),
      items,
      mediaType: 'movie',
      rotationSeed: 0,
      nowMs: NOW,
    });

    expect(slider?.items.map((item) => item.tmdbId)).toEqual([27205]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('recorre ao cache vencido quando está offline', async () => {
    const items = [makeItem({ title: 'Matrix', tmdbId: 603, userRating: 8.5 })];
    await seedCache(
      db,
      'movie',
      'Matrix',
      [
        {
          tmdbId: 155,
          mediaType: 'movie',
          title: 'Batman',
          originalTitle: null,
          overview: null,
          posterPath: null,
          releaseYear: 2005,
          popularity: 8,
        },
      ],
      new Date(NOW - 30 * HOUR_MS).toISOString()
    );
    const fetchImpl = jest.fn(async () => {
      throw new Error('sem conexão');
    });

    const slider = await loadExternalRecommendationSlider({
      db,
      client: createTmdbClient(db, {
        fetchImpl: fetchImpl as unknown as typeof fetch,
        envApiKey: 'key',
      }),
      items,
      mediaType: 'movie',
      rotationSeed: 0,
      nowMs: NOW,
    });

    expect(slider?.items.map((item) => item.tmdbId)).toEqual([155]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('sem chave usa o cache salvo e nunca consulta a rede', async () => {
    const items = [makeItem({ title: 'Matrix', tmdbId: 603, userRating: 8.5 })];
    await seedCache(
      db,
      'movie',
      'Matrix',
      [
        {
          tmdbId: 27205,
          mediaType: 'movie',
          title: 'A origem',
          originalTitle: null,
          overview: null,
          posterPath: null,
          releaseYear: 2010,
          popularity: 10,
        },
      ],
      new Date(NOW - 48 * HOUR_MS).toISOString()
    );
    const fetchImpl = jest.fn();

    const slider = await loadExternalRecommendationSlider({
      db,
      client: createTmdbClient(db, {
        fetchImpl: fetchImpl as unknown as typeof fetch,
        envApiKey: '',
      }),
      items,
      mediaType: 'movie',
      rotationSeed: 0,
      nowMs: NOW,
    });

    expect(slider?.items.map((item) => item.tmdbId)).toEqual([27205]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('oculta silenciosamente quando não há conexão nem cache', async () => {
    const items = [makeItem({ title: 'Matrix', tmdbId: 603, userRating: 8.5 })];
    const fetchImpl = jest.fn();

    const slider = await loadExternalRecommendationSlider({
      db,
      client: createTmdbClient(db, {
        fetchImpl: fetchImpl as unknown as typeof fetch,
        envApiKey: '',
      }),
      items,
      mediaType: 'movie',
      rotationSeed: 0,
      nowMs: NOW,
    });

    expect(slider).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('oculta o slider quando todos os resultados já estão na biblioteca', async () => {
    const items = [
      makeItem({ title: 'Matrix', tmdbId: 603, userRating: 8.5 }),
      makeItem({ id: 2, title: 'A origem', tmdbId: 27205, status: 'COMPLETED' }),
    ];
    const fetchImpl = jest.fn(async () =>
      recommendationsResponse([{ id: 27205, title: 'A origem' }])
    );

    const slider = await loadExternalRecommendationSlider({
      db,
      client: createTmdbClient(db, {
        fetchImpl: fetchImpl as unknown as typeof fetch,
        envApiKey: 'key',
      }),
      items,
      mediaType: 'movie',
      rotationSeed: 0,
      nowMs: NOW,
    });

    expect(slider).toBeNull();
  });
});
