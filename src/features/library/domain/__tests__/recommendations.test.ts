import {
  buildSmartShelves,
  pickHeroRecommendation,
} from '@/features/library/domain/recommendations';
import type { MediaItemWithProgress } from '@/types/models';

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
    completedAt: null,
    lastActivityAt: '2024-01-01T00:00:00.000Z',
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

describe('sugestão principal da Home', () => {
  it('prioriza uma série em reta final mesmo com afinidade de gênero disponível', () => {
    const items = [
      makeItem({
        id: 1,
        mediaType: 'series',
        title: 'Reta final',
        status: 'WATCHING',
        episodeCount: 10,
        watchedEpisodeCount: 8,
        userRating: 8,
        genres: ['Drama'],
        lastActivityAt: '2024-03-01T00:00:00.000Z',
      }),
      makeItem({
        id: 2,
        mediaType: 'movie',
        title: 'Favorito',
        userRating: 9.5,
        genres: ['Drama'],
      }),
      makeItem({
        id: 3,
        mediaType: 'movie',
        title: 'Planejado',
        status: 'PLANNED',
        genres: ['Drama'],
        dateAdded: '2024-04-01T00:00:00.000Z',
      }),
    ];

    expect(pickHeroRecommendation(items)).toMatchObject({
      kind: 'final-stretch',
      reason: 'Faltam poucos episódios para concluir',
      actionLabel: 'Continuar',
    });
    expect(pickHeroRecommendation(items)?.item.id).toBe(1);
  });

  it('sugere um planejado que combina com o gênero mais bem avaliado', () => {
    const items = [
      makeItem({
        id: 1,
        mediaType: 'movie',
        title: 'Favorito',
        userRating: 8.8,
        genres: ['Drama'],
      }),
      makeItem({
        id: 2,
        mediaType: 'movie',
        title: 'Planejado Drama',
        status: 'PLANNED',
        genres: ['Drama'],
        dateAdded: '2024-03-01T00:00:00.000Z',
      }),
      makeItem({
        id: 3,
        mediaType: 'movie',
        title: 'Planejado Comédia',
        status: 'PLANNED',
        genres: ['Comédia'],
        dateAdded: '2024-06-01T00:00:00.000Z',
      }),
    ];

    const hero = pickHeroRecommendation(items);
    expect(hero?.item.id).toBe(2);
    expect(hero?.reason).toBe('Combina com seus favoritos de Drama');
    expect(hero?.actionLabel).toBe('Ver detalhes');
  });

  it('retoma a série em andamento mais recente quando não há reta final', () => {
    const items = [
      makeItem({
        id: 1,
        mediaType: 'series',
        title: 'Mais recente',
        status: 'WATCHING',
        episodeCount: 10,
        watchedEpisodeCount: 4,
        lastActivityAt: '2024-05-01T00:00:00.000Z',
      }),
      makeItem({
        id: 2,
        mediaType: 'series',
        title: 'Mais antiga',
        status: 'WATCHING',
        episodeCount: 10,
        watchedEpisodeCount: 3,
        lastActivityAt: '2024-01-01T00:00:00.000Z',
      }),
    ];

    const hero = pickHeroRecommendation(items);
    expect(hero?.item.id).toBe(1);
    expect(hero?.reason).toBe('Continue de onde parou');
    expect(hero?.actionLabel).toBe('Continuar');
  });

  it('cai no planejado mais recente quando não há retomada possível', () => {
    const items = [
      makeItem({
        id: 1,
        mediaType: 'movie',
        title: 'Antigo',
        status: 'PLANNED',
        dateAdded: '2024-01-01T00:00:00.000Z',
      }),
      makeItem({
        id: 2,
        mediaType: 'series',
        title: 'Recente',
        status: 'PLANNED',
        dateAdded: '2024-06-01T00:00:00.000Z',
      }),
    ];

    const hero = pickHeroRecommendation(items);
    expect(hero?.item.id).toBe(2);
    expect(hero?.reason).toBe('Na sua lista Quero assistir');
  });

  it('não retorna sugestão quando a biblioteca não tem candidatos', () => {
    const items = [
      makeItem({ id: 1, status: 'DROPPED', userRating: 4, genres: ['Drama'] }),
    ];

    expect(pickHeroRecommendation(items)).toBeNull();
  });
});

describe('prateleiras inteligentes da Home', () => {
  it('monta a prateleira Na reta final com séries entre 70% e 99%', () => {
    const items = [
      makeItem({
        id: 1,
        mediaType: 'series',
        status: 'WATCHING',
        episodeCount: 10,
        watchedEpisodeCount: 8,
      }),
      makeItem({
        id: 2,
        mediaType: 'series',
        status: 'PAUSED',
        episodeCount: 10,
        watchedEpisodeCount: 7,
      }),
      makeItem({
        id: 3,
        mediaType: 'series',
        status: 'WATCHING',
        episodeCount: 10,
        watchedEpisodeCount: 5,
      }),
      makeItem({
        id: 4,
        mediaType: 'series',
        status: 'COMPLETED',
        episodeCount: 10,
        watchedEpisodeCount: 10,
      }),
      makeItem({
        id: 5,
        mediaType: 'series',
        status: 'PAUSED',
        episodeCount: 10,
        watchedEpisodeCount: 9,
      }),
    ];

    const shelf = buildSmartShelves(items).find((entry) => entry.key === 'final-stretch');
    expect(shelf?.items.map((item) => item.id)).toEqual([5, 1, 2]);
  });

  it('gera a prateleira Porque você curtiu com o gênero predominante', () => {
    const items = [
      makeItem({ id: 1, userRating: 8, genres: ['Drama'] }),
      makeItem({ id: 2, userRating: 9, genres: ['Drama'] }),
      makeItem({
        id: 3,
        status: 'PLANNED',
        genres: ['Drama'],
        dateAdded: '2024-02-01T00:00:00.000Z',
      }),
      makeItem({
        id: 4,
        mediaType: 'series',
        status: 'PAUSED',
        genres: ['Drama'],
        dateAdded: '2024-03-01T00:00:00.000Z',
      }),
      makeItem({
        id: 5,
        status: 'PLANNED',
        genres: ['Comédia'],
        dateAdded: '2024-04-01T00:00:00.000Z',
      }),
    ];

    const shelf = buildSmartShelves(items).find((entry) => entry.key === 'genre-drama');
    expect(shelf?.title).toBe('Porque você curtiu Drama');
    expect(shelf?.items.map((item) => item.id)).toEqual([4, 3]);
  });

  it('ordena a fila Quero assistir pela adição mais recente', () => {
    const items = [
      makeItem({
        id: 1,
        status: 'PLANNED',
        dateAdded: '2024-01-01T00:00:00.000Z',
      }),
      makeItem({
        id: 2,
        status: 'PLANNED',
        dateAdded: '2024-05-01T00:00:00.000Z',
      }),
    ];

    const shelf = buildSmartShelves(items).find((entry) => entry.key === 'planned');
    expect(shelf?.items.map((item) => item.id)).toEqual([2, 1]);
  });

  it('prioriza para reassistir os favoritos assistidos há mais tempo', () => {
    const items = [
      makeItem({
        id: 1,
        userRating: 9,
        lastWatchedAt: '2024-01-01T00:00:00.000Z',
      }),
      makeItem({
        id: 2,
        userRating: 8.5,
        lastWatchedAt: '2024-06-01T00:00:00.000Z',
      }),
      makeItem({
        id: 3,
        userRating: 8,
        lastWatchedAt: '2023-01-01T00:00:00.000Z',
      }),
    ];

    const shelf = buildSmartShelves(items).find((entry) => entry.key === 'rewatch');
    expect(shelf?.items.map((item) => item.id)).toEqual([1, 2]);
  });

  it('omite prateleiras vazias', () => {
    const items = [
      makeItem({ id: 1, status: 'DROPPED', userRating: 6, genres: ['Drama'] }),
    ];

    expect(buildSmartShelves(items)).toEqual([]);
  });
});
