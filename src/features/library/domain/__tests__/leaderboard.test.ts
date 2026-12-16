import { buildLeaderboard } from '@/features/library/domain/leaderboard';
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

describe('leaderboard pessoal', () => {
  it('separa estritamente séries e filmes, sem misturar os tipos', () => {
    const items = [
      makeItem({ id: 1, mediaType: 'series', title: 'Série', userRating: 9 }),
      makeItem({ id: 2, mediaType: 'movie', title: 'Filme', userRating: 8 }),
    ];

    expect(buildLeaderboard(items, 'series').map((entry) => entry.item.id)).toEqual([1]);
    expect(buildLeaderboard(items, 'movie').map((entry) => entry.item.id)).toEqual([2]);
  });

  it('exclui títulos sem nota pessoal', () => {
    const items = [
      makeItem({ id: 1, mediaType: 'movie', userRating: null }),
      makeItem({ id: 2, mediaType: 'movie', userRating: 7.5 }),
    ];

    const leaderboard = buildLeaderboard(items, 'movie');
    expect(leaderboard).toHaveLength(1);
    expect(leaderboard[0]).toMatchObject({ rank: 1, rating: 7.5 });
    expect(leaderboard[0]?.item.id).toBe(2);
  });

  it('ordena pela nota geral em ordem decrescente e atribui posições', () => {
    const items = [
      makeItem({ id: 1, title: 'Bom', userRating: 7 }),
      makeItem({ id: 2, title: 'Ótimo', userRating: 9.4 }),
      makeItem({ id: 3, title: 'Ok', userRating: 8.2 }),
    ];

    expect(buildLeaderboard(items, 'movie').map((entry) => [entry.rank, entry.item.id])).toEqual([
      [1, 2],
      [2, 3],
      [3, 1],
    ]);
  });

  it('nas séries usa a média dos episódios como primeiro desempate, com nulos ao final', () => {
    const items = [
      makeItem({
        id: 1,
        mediaType: 'series',
        title: 'Sem média',
        userRating: 9,
        episodeAverageRating: null,
      }),
      makeItem({
        id: 2,
        mediaType: 'series',
        title: 'Média menor',
        userRating: 9,
        episodeAverageRating: 7.8,
      }),
      makeItem({
        id: 3,
        mediaType: 'series',
        title: 'Média maior',
        userRating: 9,
        episodeAverageRating: 8.9,
      }),
    ];

    expect(buildLeaderboard(items, 'series').map((entry) => entry.item.id)).toEqual([3, 2, 1]);
  });

  it('ignora a média de episódios ao ranquear filmes', () => {
    const items = [
      makeItem({
        id: 1,
        mediaType: 'movie',
        title: 'Filme A',
        userRating: 8,
        episodeAverageRating: 9.9,
        lastActivityAt: '2024-01-01T00:00:00.000Z',
      }),
      makeItem({
        id: 2,
        mediaType: 'movie',
        title: 'Filme B',
        userRating: 8,
        episodeAverageRating: null,
        lastActivityAt: '2024-05-01T00:00:00.000Z',
      }),
    ];

    expect(buildLeaderboard(items, 'movie').map((entry) => entry.item.id)).toEqual([2, 1]);
  });

  it('desempata pela última visualização e depois pela atividade recente', () => {
    const items = [
      makeItem({
        id: 1,
        userRating: 8,
        lastWatchedAt: '2024-01-01T00:00:00.000Z',
        lastActivityAt: '2024-01-01T00:00:00.000Z',
      }),
      makeItem({
        id: 2,
        userRating: 8,
        lastWatchedAt: '2024-03-01T00:00:00.000Z',
        lastActivityAt: '2024-03-01T00:00:00.000Z',
      }),
      makeItem({
        id: 3,
        userRating: 8,
        lastWatchedAt: null,
        lastActivityAt: '2024-06-01T00:00:00.000Z',
      }),
    ];

    expect(buildLeaderboard(items, 'movie').map((entry) => entry.item.id)).toEqual([2, 1, 3]);
  });
});
