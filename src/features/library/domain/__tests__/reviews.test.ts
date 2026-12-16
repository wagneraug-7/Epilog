import type { MediaItemWithProgress } from '@/types/models';
import {
  buildMovieReviewSummaries,
  buildSeriesReviewSummaries,
  hasWrittenNotes,
  seriesReviewCountLabel,
} from '@/features/library/domain/reviews';

function makeItem(
  overrides: Partial<MediaItemWithProgress> = {}
): MediaItemWithProgress {
  return {
    id: 1,
    tmdbId: null,
    mediaType: 'series',
    title: 'Título',
    originalTitle: null,
    overview: null,
    posterPath: null,
    releaseYear: 2000,
    genres: [],
    runtime: null,
    status: 'PLANNED',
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

describe('filtros de resenhas', () => {
  it('considera apenas texto não vazio', () => {
    expect(hasWrittenNotes('  Texto ')).toBe(true);
    expect(hasWrittenNotes('   ')).toBe(false);
    expect(hasWrittenNotes(null)).toBe(false);
    expect(hasWrittenNotes(undefined)).toBe(false);
  });

  it('lista séries com resenha geral ou episódios comentados, em ordem alfabética', () => {
    const items = [
      makeItem({ id: 1, title: 'Beta', notes: null }),
      makeItem({ id: 2, title: 'Alfa', notes: '  Minha resenha.  ' }),
      makeItem({ id: 3, title: 'Gama', notes: '   ' }),
      makeItem({ id: 4, title: 'Filme', mediaType: 'movie', notes: 'Comentário.' }),
    ];
    const counts = new Map<number, number>([
      [1, 3],
      [2, 0],
      [3, 0],
      [4, 2],
    ]);

    const summaries = buildSeriesReviewSummaries(items, counts);

    expect(summaries.map((summary) => summary.item.title)).toEqual(['Alfa', 'Beta']);
    expect(summaries[0]).toMatchObject({
      generalNotes: 'Minha resenha.',
      commentedEpisodeCount: 0,
    });
    expect(summaries[1]).toMatchObject({
      generalNotes: null,
      commentedEpisodeCount: 3,
    });
  });

  it('lista apenas filmes com anotação escrita', () => {
    const items = [
      makeItem({ id: 1, mediaType: 'movie', title: 'Com texto', notes: '  Ótimo.  ' }),
      makeItem({ id: 2, mediaType: 'movie', title: 'Em branco', notes: '   ' }),
      makeItem({ id: 3, mediaType: 'movie', title: 'Sem nota', notes: null }),
      makeItem({ id: 4, mediaType: 'series', title: 'Série', notes: 'Resenha.' }),
    ];

    const summaries = buildMovieReviewSummaries(items);

    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toMatchObject({
      item: { title: 'Com texto' },
      notes: 'Ótimo.',
    });
  });

  it('monta o contador exato do card', () => {
    expect(
      seriesReviewCountLabel({ generalNotes: 'Resenha', commentedEpisodeCount: 5 })
    ).toBe('Resenha geral + 5 episódios comentados');
    expect(
      seriesReviewCountLabel({ generalNotes: 'Resenha', commentedEpisodeCount: 1 })
    ).toBe('Resenha geral + 1 episódio comentado');
    expect(
      seriesReviewCountLabel({ generalNotes: 'Resenha', commentedEpisodeCount: 0 })
    ).toBe('Resenha geral');
    expect(
      seriesReviewCountLabel({ generalNotes: null, commentedEpisodeCount: 5 })
    ).toBe('5 episódios comentados');
  });
});
