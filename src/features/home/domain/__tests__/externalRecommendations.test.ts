import type { MediaItemWithProgress } from '@/types/models';
import type { TmdbSearchItem } from '@/services/tmdb/types';
import {
  collectLibraryTmdbIds,
  filterUnsavedRecommendations,
  isExternalRecommendationCacheFresh,
  isExternalRecommendationCandidate,
  listExternalRecommendationCandidates,
  sanitizeExternalRecommendations,
  selectExternalRecommendationSource,
} from '@/features/home/domain/externalRecommendations';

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
    ...overrides,
  };
}

function makeRecommendation(
  overrides: Partial<TmdbSearchItem> = {}
): TmdbSearchItem {
  return {
    tmdbId: 550,
    mediaType: 'movie',
    title: 'Clube da Luta',
    originalTitle: 'Fight Club',
    overview: null,
    posterPath: '/fight-club.jpg',
    releaseYear: 1999,
    popularity: 10,
    ...overrides,
  };
}

describe('motor de recomendações externas', () => {
  it('aceita apenas títulos concluídos, com nota >= 7,0 e tmdb_id', () => {
    expect(
      isExternalRecommendationCandidate(
        makeItem({ status: 'COMPLETED', userRating: 7.0, tmdbId: 603 })
      )
    ).toBe(true);
    expect(
      isExternalRecommendationCandidate(
        makeItem({ status: 'COMPLETED', userRating: 6.9, tmdbId: 603 })
      )
    ).toBe(false);
    expect(
      isExternalRecommendationCandidate(
        makeItem({ status: 'WATCHING', userRating: 9.5, tmdbId: 603 })
      )
    ).toBe(false);
    expect(
      isExternalRecommendationCandidate(
        makeItem({ status: 'COMPLETED', userRating: 9.5, tmdbId: null })
      )
    ).toBe(false);
    expect(
      isExternalRecommendationCandidate(
        makeItem({ status: 'COMPLETED', userRating: null, tmdbId: 603 })
      )
    ).toBe(false);

    const items = [
      makeItem({ id: 1, title: 'Filme bom', tmdbId: 1, userRating: 7.0 }),
      makeItem({ id: 2, title: 'Filme nota baixa', tmdbId: 2, userRating: 6.9 }),
      makeItem({
        id: 3,
        title: 'Série em andamento',
        mediaType: 'series',
        status: 'WATCHING',
        tmdbId: 3,
        userRating: 9.5,
      }),
      makeItem({ id: 4, title: 'Sem TMDB', tmdbId: null, userRating: 9.5 }),
      makeItem({
        id: 5,
        title: 'Série boa',
        mediaType: 'series',
        tmdbId: 4,
        userRating: 8.5,
      }),
    ];

    expect(
      listExternalRecommendationCandidates(items, 'movie').map((entry) => entry.item.title)
    ).toEqual(['Filme bom']);
    expect(
      listExternalRecommendationCandidates(items, 'series').map((entry) => entry.item.title)
    ).toEqual(['Série boa']);
  });

  it('prioriza as notas mais altas e rotaciona dentro da janela dos favoritos', () => {
    const items = [
      makeItem({ id: 1, title: 'Nota 9,5', tmdbId: 1, userRating: 9.5 }),
      makeItem({ id: 2, title: 'Nota 9,4', tmdbId: 2, userRating: 9.4 }),
      makeItem({ id: 3, title: 'Nota 9,3', tmdbId: 3, userRating: 9.3 }),
      makeItem({ id: 4, title: 'Nota 9,2', tmdbId: 4, userRating: 9.2 }),
    ];

    expect(selectExternalRecommendationSource(items, 'movie', 0)?.item.title).toBe(
      'Nota 9,5'
    );
    expect(selectExternalRecommendationSource(items, 'movie', 1)?.item.title).toBe(
      'Nota 9,4'
    );
    expect(selectExternalRecommendationSource(items, 'movie', 2)?.item.title).toBe(
      'Nota 9,3'
    );
    // A janela volta ao início e o quarto colocado nunca é escolhido.
    expect(selectExternalRecommendationSource(items, 'movie', 3)?.item.title).toBe(
      'Nota 9,5'
    );
    expect(selectExternalRecommendationSource(items, 'movie', -1)?.item.title).toBe(
      'Nota 9,3'
    );
    expect(selectExternalRecommendationSource(items, 'series', 0)).toBeNull();
  });

  it('remove títulos já salvos em qualquer status e duplicatas do TMDB', () => {
    const items = [
      makeItem({ id: 1, tmdbId: 550, status: 'PLANNED' }),
      makeItem({ id: 2, tmdbId: 680, status: 'WATCHING' }),
      makeItem({ id: 3, tmdbId: 13, status: 'DROPPED' }),
      makeItem({ id: 4, tmdbId: null }),
    ];
    const recommendations = [
      makeRecommendation({ tmdbId: 550, title: 'Já planejado' }),
      makeRecommendation({ tmdbId: 680, title: 'Já assistindo' }),
      makeRecommendation({ tmdbId: 13, title: 'Já descartado' }),
      makeRecommendation({ tmdbId: 27205, title: 'A origem' }),
      makeRecommendation({ tmdbId: 27205, title: 'A origem (duplicada)' }),
      makeRecommendation({ tmdbId: 155, title: 'Batman' }),
    ];

    const filtered = filterUnsavedRecommendations(
      recommendations,
      collectLibraryTmdbIds(items)
    );

    expect(filtered.map((item) => item.title)).toEqual(['A origem', 'Batman']);
  });

  it('considera o cache fresco por 24 horas', () => {
    const now = Date.parse('2024-06-10T12:00:00.000Z');
    expect(isExternalRecommendationCacheFresh('2024-06-10T00:00:00.000Z', now)).toBe(
      true
    );
    expect(isExternalRecommendationCacheFresh('2024-06-09T11:59:59.000Z', now)).toBe(
      false
    );
    expect(isExternalRecommendationCacheFresh('data inválida', now)).toBe(false);
    expect(isExternalRecommendationCacheFresh('2024-06-11T00:00:00.000Z', now)).toBe(
      false
    );
  });

  it('saneia o payload do cache e descarta entradas inválidas', () => {
    const sanitized = sanitizeExternalRecommendations([
      makeRecommendation({ tmdbId: 550, title: '  Clube da Luta  ' }),
      makeRecommendation({ tmdbId: 550, title: 'Duplicado' }),
      { tmdbId: 'inválido', mediaType: 'movie', title: 'Ruim' },
      { tmdbId: 7, mediaType: 'anime', title: 'Tipo errado' },
      { tmdbId: 8, mediaType: 'movie', title: '   ' },
      null,
      'texto',
      { tmdbId: 27205, mediaType: 'movie', title: 'A origem', releaseYear: '1999' },
    ]);

    expect(sanitized).toHaveLength(2);
    expect(sanitized[0]).toMatchObject({ tmdbId: 550, title: 'Clube da Luta' });
    expect(sanitized[1]).toMatchObject({
      tmdbId: 27205,
      title: 'A origem',
      releaseYear: null,
    });
    expect(sanitizeExternalRecommendations({})).toEqual([]);
  });
});
