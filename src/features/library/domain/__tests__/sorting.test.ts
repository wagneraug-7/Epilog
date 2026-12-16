import {
  LIBRARY_SORT_OPTIONS,
  getLibraryProgress,
  groupLibraryItemsByStatus,
  sortLibraryItems,
} from '@/features/library/domain/sorting';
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

describe('ordenação da biblioteca', () => {
  it('ordena por atividade recente, com título como desempate', () => {
    const items = [
      makeItem({ id: 1, title: 'Antigo', lastActivityAt: '2024-01-01T00:00:00.000Z' }),
      makeItem({ id: 2, title: 'Beta', lastActivityAt: '2024-03-01T00:00:00.000Z' }),
      makeItem({ id: 3, title: 'Alfa', lastActivityAt: '2024-03-01T00:00:00.000Z' }),
      makeItem({ id: 4, title: 'Meio', lastActivityAt: '2024-02-01T00:00:00.000Z' }),
    ];

    expect(sortLibraryItems(items, 'recent_activity').map((item) => item.id)).toEqual([
      3, 2, 4, 1,
    ]);
  });

  it('ordena por status na ordem WATCHING, PLANNED, PAUSED, COMPLETED e DROPPED', () => {
    const items = [
      makeItem({ id: 1, status: 'DROPPED', lastActivityAt: '2024-01-01T00:00:00.000Z' }),
      makeItem({ id: 2, status: 'COMPLETED', lastActivityAt: '2024-02-01T00:00:00.000Z' }),
      makeItem({ id: 3, status: 'PAUSED', lastActivityAt: '2024-03-01T00:00:00.000Z' }),
      makeItem({
        id: 4,
        status: 'PLANNED',
        title: 'Planejado B',
        lastActivityAt: '2024-04-01T00:00:00.000Z',
      }),
      makeItem({
        id: 5,
        status: 'PLANNED',
        title: 'Planejado A',
        lastActivityAt: '2024-04-01T00:00:00.000Z',
      }),
      makeItem({ id: 6, status: 'WATCHING', lastActivityAt: '2024-05-01T00:00:00.000Z' }),
    ];

    expect(sortLibraryItems(items, 'status').map((item) => item.id)).toEqual([
      6, 5, 4, 3, 2, 1,
    ]);
  });

  it('ordena alfabeticamente de A-Z e Z-A ignorando maiúsculas', () => {
    const items = [
      makeItem({ id: 1, title: 'Gama' }),
      makeItem({ id: 2, title: 'alfa' }),
      makeItem({ id: 3, title: 'Beta' }),
    ];

    expect(sortLibraryItems(items, 'title_asc').map((item) => item.title)).toEqual([
      'alfa',
      'Beta',
      'Gama',
    ]);
    expect(sortLibraryItems(items, 'title_desc').map((item) => item.title)).toEqual([
      'Gama',
      'Beta',
      'alfa',
    ]);
  });

  it('ordena por ano de lançamento mantendo nulos ao final', () => {
    const items = [
      makeItem({ id: 1, title: 'Recente', releaseYear: 2020 }),
      makeItem({ id: 2, title: 'Sem ano', releaseYear: null }),
      makeItem({ id: 3, title: 'Clássico', releaseYear: 1999 }),
      makeItem({ id: 4, title: 'Intermediário', releaseYear: 2010 }),
    ];

    expect(
      sortLibraryItems(items, 'release_year_desc').map((item) => item.releaseYear)
    ).toEqual([2020, 2010, 1999, null]);
    expect(
      sortLibraryItems(items, 'release_year_asc').map((item) => item.releaseYear)
    ).toEqual([1999, 2010, 2020, null]);
  });

  it('calcula o progresso de séries e filmes', () => {
    expect(
      getLibraryProgress(
        makeItem({ mediaType: 'series', episodeCount: 10, watchedEpisodeCount: 5 })
      )
    ).toBe(50);
    expect(
      getLibraryProgress(
        makeItem({ mediaType: 'series', episodeCount: 0, watchedEpisodeCount: 0 })
      )
    ).toBe(0);
    expect(
      getLibraryProgress(makeItem({ mediaType: 'movie', status: 'COMPLETED' }))
    ).toBe(100);
    expect(
      getLibraryProgress(makeItem({ mediaType: 'movie', status: 'WATCHING' }))
    ).toBe(0);
  });

  it('ordena por maior progresso com atividade recente como desempate', () => {
    const items = [
      makeItem({
        id: 1,
        title: 'Série 50%',
        mediaType: 'series',
        episodeCount: 10,
        watchedEpisodeCount: 5,
        lastActivityAt: '2024-02-01T00:00:00.000Z',
      }),
      makeItem({
        id: 2,
        title: 'Série 100%',
        mediaType: 'series',
        episodeCount: 10,
        watchedEpisodeCount: 10,
        lastActivityAt: '2024-03-01T00:00:00.000Z',
      }),
      makeItem({
        id: 3,
        title: 'Filme concluído',
        mediaType: 'movie',
        status: 'COMPLETED',
        lastActivityAt: '2024-04-01T00:00:00.000Z',
      }),
      makeItem({
        id: 4,
        title: 'Filme planejado',
        mediaType: 'movie',
        status: 'PLANNED',
        lastActivityAt: '2024-01-02T00:00:00.000Z',
      }),
      makeItem({
        id: 5,
        title: 'Série sem episódios',
        mediaType: 'series',
        episodeCount: 0,
        lastActivityAt: '2024-01-01T00:00:00.000Z',
      }),
    ];

    expect(sortLibraryItems(items, 'progress_desc').map((item) => item.id)).toEqual([
      3, 2, 1, 4, 5,
    ]);
  });

  it('ordena por maior nota pessoal mantendo sem nota ao final', () => {
    const items = [
      makeItem({ id: 1, title: 'Nota 6', userRating: 6 }),
      makeItem({ id: 2, title: 'Sem nota B', userRating: null, lastActivityAt: '2024-01-01T00:00:00.000Z' }),
      makeItem({
        id: 3,
        title: 'Nota 9',
        userRating: 9,
        lastActivityAt: '2024-02-01T00:00:00.000Z',
      }),
      makeItem({
        id: 4,
        title: 'Nota 9 recente',
        userRating: 9,
        lastActivityAt: '2024-03-01T00:00:00.000Z',
      }),
      makeItem({ id: 5, title: 'Sem nota A', userRating: null, lastActivityAt: '2024-02-01T00:00:00.000Z' }),
    ];

    expect(sortLibraryItems(items, 'rating_desc').map((item) => item.id)).toEqual([
      4, 3, 1, 5, 2,
    ]);
  });

  it('ordena por data de adição decrescente', () => {
    const items = [
      makeItem({ id: 1, dateAdded: '2024-01-01T00:00:00.000Z' }),
      makeItem({ id: 2, dateAdded: '2024-03-01T00:00:00.000Z' }),
      makeItem({ id: 3, dateAdded: '2024-02-01T00:00:00.000Z' }),
    ];

    expect(sortLibraryItems(items, 'date_added_desc').map((item) => item.id)).toEqual([
      2, 3, 1,
    ]);
  });

  it('não muta a lista original e mantém o tamanho em todos os critérios', () => {
    const items = [
      makeItem({ id: 1, title: 'B' }),
      makeItem({ id: 2, title: 'A' }),
    ];
    const original = items.map((item) => item.id);

    for (const option of LIBRARY_SORT_OPTIONS) {
      const sorted = sortLibraryItems(items, option.value);
      expect(sorted).toHaveLength(items.length);
      expect(sorted).not.toBe(items);
    }
    expect(items.map((item) => item.id)).toEqual(original);
  });
});

describe('agrupamento por status', () => {
  it('cria seções não vazias na ordem canônica com contagem e rótulo', () => {
    const items = [
      makeItem({ id: 1, status: 'PLANNED' }),
      makeItem({ id: 2, status: 'WATCHING' }),
      makeItem({ id: 3, status: 'DROPPED' }),
      makeItem({ id: 4, status: 'PLANNED' }),
      makeItem({ id: 5, status: 'PAUSED' }),
      makeItem({ id: 6, status: 'COMPLETED' }),
    ];

    const sections = groupLibraryItemsByStatus(items);

    expect(sections.map((section) => section.status)).toEqual([
      'WATCHING',
      'PLANNED',
      'PAUSED',
      'COMPLETED',
      'DROPPED',
    ]);
    expect(sections.map((section) => section.count)).toEqual([1, 2, 1, 1, 1]);
    expect(sections.map((section) => section.label)).toEqual([
      'Assistindo',
      'Quero assistir',
      'Pausados',
      'Concluídos',
      'Abandonados',
    ]);
    expect(sections[1]?.items.map((item) => item.id)).toEqual([1, 4]);
    for (const section of sections) {
      expect(section.items.every((item) => item.status === section.status)).toBe(true);
      expect(section.count).toBe(section.items.length);
    }
  });

  it('descarta seções vazias e retorna lista vazia quando não há itens', () => {
    const sections = groupLibraryItemsByStatus([
      makeItem({ id: 1, status: 'PAUSED' }),
    ]);

    expect(sections.map((section) => section.status)).toEqual(['PAUSED']);
    expect(groupLibraryItemsByStatus([])).toEqual([]);
  });
});
