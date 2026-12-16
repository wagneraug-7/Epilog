import {
  availableRecommendationSources,
  buildRecommendationFeed,
  filterRecommendationFeed,
  listRecommendationSources,
  paginateRecommendationFeed,
  recommendationSourceKey,
  type RecommendationSource,
} from '@/features/recommendations/domain/recommendationFeed';
import type { TmdbSearchItem } from '@/services/tmdb/types';
import type { MediaItemWithProgress } from '@/types/models';

function makeItem(overrides: Partial<MediaItemWithProgress> = {}): MediaItemWithProgress {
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

function makeRecommendation(
  tmdbId: number,
  mediaType: 'movie' | 'series',
  title = `Recomendado ${tmdbId}`
): TmdbSearchItem {
  return {
    tmdbId,
    mediaType,
    title,
    originalTitle: null,
    overview: null,
    posterPath: null,
    releaseYear: 2020,
    popularity: 10,
  };
}

const MOVIE_SOURCE: RecommendationSource = {
  tmdbId: 100,
  mediaType: 'movie',
  title: 'Filme favorito',
  rating: 9.5,
};

const SERIES_SOURCE: RecommendationSource = {
  tmdbId: 200,
  mediaType: 'series',
  title: 'Série favorita',
  rating: 8.5,
};

describe('feed de recomendações', () => {
  it('seleciona as obras mais bem avaliadas como sementes', () => {
    const sources = listRecommendationSources([
      makeItem({ id: 1, tmdbId: 100, title: 'Filme favorito', userRating: 9.5 }),
      makeItem({
        id: 2,
        tmdbId: 200,
        mediaType: 'series',
        title: 'Série favorita',
        userRating: 8.5,
      }),
      makeItem({ id: 3, tmdbId: 300, title: 'Nota baixa', userRating: 6.9 }),
      makeItem({
        id: 4,
        tmdbId: 400,
        title: 'Sem nota',
        userRating: null,
      }),
      makeItem({ id: 5, tmdbId: null, title: 'Manual', userRating: 10 }),
      makeItem({
        id: 6,
        tmdbId: 500,
        title: 'Em andamento',
        status: 'WATCHING',
        userRating: 10,
      }),
    ]);

    expect(sources).toEqual([
      { tmdbId: 100, mediaType: 'movie', title: 'Filme favorito', rating: 9.5 },
      { tmdbId: 200, mediaType: 'series', title: 'Série favorita', rating: 8.5 },
    ]);
  });

  it('respeita o limite de sementes', () => {
    const items = Array.from({ length: 8 }, (_, index) =>
      makeItem({
        id: index + 1,
        tmdbId: 1000 + index,
        title: `Título ${index}`,
        userRating: 10 - index * 0.1,
      })
    );

    expect(listRecommendationSources(items, 3)).toHaveLength(3);
  });

  it('remove títulos da biblioteca e duplicatas entre bases', () => {
    const results = new Map<string, TmdbSearchItem[]>([
      [
        recommendationSourceKey(MOVIE_SOURCE),
        [
          makeRecommendation(101, 'movie', 'Novo filme'),
          makeRecommendation(102, 'movie', 'Já salvo'),
          makeRecommendation(101, 'movie', 'Repetido'),
        ],
      ],
      [
        recommendationSourceKey(SERIES_SOURCE),
        [
          makeRecommendation(201, 'series', 'Nova série'),
          makeRecommendation(101, 'movie', 'Repetido entre bases'),
        ],
      ],
    ]);

    const feed = buildRecommendationFeed(
      [MOVIE_SOURCE, SERIES_SOURCE],
      results,
      [
        makeItem({ tmdbId: 102, mediaType: 'movie' }),
        makeItem({ tmdbId: 201, mediaType: 'movie', title: 'Mesmo id, outro tipo' }),
      ]
    );

    expect(feed.map((entry) => entry.item.tmdbId)).toEqual([101, 201]);
    expect(feed[0]).toMatchObject({
      sourceTitle: 'Filme favorito',
      sourceTmdbId: 100,
      sourceMediaType: 'movie',
    });
    expect(feed[1]?.sourceTitle).toBe('Série favorita');
  });

  it('filtra por tipo e por obra-base', () => {
    const feed = buildRecommendationFeed(
      [MOVIE_SOURCE, SERIES_SOURCE],
      new Map([
        [recommendationSourceKey(MOVIE_SOURCE), [makeRecommendation(101, 'movie')]],
        [recommendationSourceKey(SERIES_SOURCE), [makeRecommendation(201, 'series')]],
      ]),
      []
    );

    expect(filterRecommendationFeed(feed, 'all', null)).toHaveLength(2);
    expect(filterRecommendationFeed(feed, 'movie', null).map((entry) => entry.item.tmdbId)).toEqual([
      101,
    ]);
    expect(filterRecommendationFeed(feed, 'series', null).map((entry) => entry.item.tmdbId)).toEqual([
      201,
    ]);
    expect(
      filterRecommendationFeed(feed, 'all', recommendationSourceKey(SERIES_SOURCE)).map(
        (entry) => entry.item.tmdbId
      )
    ).toEqual([201]);
  });

  it('lista as bases disponíveis sem repetir', () => {
    const feed = buildRecommendationFeed(
      [MOVIE_SOURCE],
      new Map([
        [
          recommendationSourceKey(MOVIE_SOURCE),
          [makeRecommendation(101, 'movie'), makeRecommendation(103, 'movie')],
        ],
      ]),
      []
    );

    expect(availableRecommendationSources(feed)).toEqual([
      {
        key: recommendationSourceKey(MOVIE_SOURCE),
        title: 'Filme favorito',
        mediaType: 'movie',
      },
    ]);
  });

  it('pagina o feed para carregar mais itens', () => {
    const items = Array.from({ length: 5 }, (_, index) =>
      makeRecommendation(300 + index, 'movie')
    );
    const feed = buildRecommendationFeed(
      [MOVIE_SOURCE],
      new Map([[recommendationSourceKey(MOVIE_SOURCE), items]]),
      []
    );

    expect(paginateRecommendationFeed(feed, 2)).toHaveLength(2);
    expect(paginateRecommendationFeed(feed, 10)).toHaveLength(5);
    expect(paginateRecommendationFeed(feed, 0)).toHaveLength(0);
  });
});
