import {
  createInputFromTmdbMovie,
  createInputFromTmdbSeries,
  toGeneratedSeasonsFromBundle,
} from '@/features/media/domain/tmdbImport';
import type { TmdbMediaDetails, TmdbSeriesBundle } from '@/services/tmdb/types';

function createMovieDetails(): TmdbMediaDetails {
  return {
    tmdbId: 603,
    mediaType: 'movie',
    title: 'Matrix',
    originalTitle: 'The Matrix',
    overview: 'Um hacker descobre a verdade sobre a realidade.',
    posterPath: '/matrix.jpg',
    releaseYear: 1999,
    genres: ['Ação', 'Ficção científica'],
    runtime: 136,
    productionStatus: 'Released',
    totalSeasons: null,
    imdbId: 'tt0133093',
    watchProviders: null,
  };
}

function createBundle(): TmdbSeriesBundle {
  return {
    media: {
      tmdbId: 1396,
      mediaType: 'series',
      title: 'Breaking Bad',
      originalTitle: 'Breaking Bad',
      overview: 'Um professor de química.',
      posterPath: '/bb.jpg',
      releaseYear: 2008,
      genres: ['Drama'],
      runtime: 45,
      productionStatus: 'Ended',
      totalSeasons: 2,
      imdbId: 'tt0903747',
      watchProviders: null,
    },
    // O cliente TMDB já entrega ordenado, mas a conversão garante a ordem.
    seasons: [
      {
        seasonNumber: 2,
        tmdbId: 3,
        name: 'Temporada 2',
        overview: null,
        airDate: '2009-03-08',
        posterPath: null,
        episodes: [
          {
            episodeNumber: 1,
            tmdbId: 30,
            name: 'Só isso',
            overview: null,
            airDate: '2009-03-08',
            runtime: 47,
            stillPath: null,
          },
        ],
      },
      {
        seasonNumber: 0,
        tmdbId: 1,
        name: 'Especiais',
        overview: 'Conteúdo extra',
        airDate: null,
        posterPath: null,
        episodes: [
          {
            episodeNumber: 1,
            tmdbId: 5,
            name: 'Bastidores',
            overview: null,
            airDate: '2009-02-20',
            runtime: 22,
            stillPath: '/special.jpg',
          },
        ],
      },
      {
        seasonNumber: 1,
        tmdbId: 2,
        name: 'Temporada 1',
        overview: null,
        airDate: '2008-01-20',
        posterPath: null,
        episodes: [
          {
            episodeNumber: 1,
            tmdbId: 10,
            name: 'Piloto',
            overview: null,
            airDate: '2008-01-20',
            runtime: 58,
            stillPath: '/still1.jpg',
          },
        ],
      },
    ],
    seasonSummaries: [
      {
        seasonNumber: 0,
        tmdbId: 1,
        name: 'Especiais',
        episodeCount: 1,
        airDate: null,
        posterPath: null,
      },
      {
        seasonNumber: 1,
        tmdbId: 2,
        name: 'Temporada 1',
        episodeCount: 1,
        airDate: '2008-01-20',
        posterPath: null,
      },
      {
        seasonNumber: 2,
        tmdbId: 3,
        name: 'Temporada 2',
        episodeCount: 1,
        airDate: '2009-03-08',
        posterPath: null,
      },
    ],
    warnings: [],
  };
}

describe('importação de filmes do TMDB', () => {
  it('converte os detalhes do filme no formato de criação local', () => {
    const input = createInputFromTmdbMovie(createMovieDetails(), 'PLANNED');

    expect(input).toMatchObject({
      tmdbId: 603,
      mediaType: 'movie',
      title: 'Matrix',
      originalTitle: 'The Matrix',
      overview: 'Um hacker descobre a verdade sobre a realidade.',
      posterPath: '/matrix.jpg',
      releaseYear: 1999,
      genres: ['Ação', 'Ficção científica'],
      runtime: 136,
      status: 'PLANNED',
      productionStatus: 'Released',
      totalSeasons: null,
      isManual: false,
      imdbId: 'tt0133093',
    });
    expect(input.seasons).toBeUndefined();
    expect(typeof input.metadataUpdatedAt).toBe('string');
    expect(input.metadataUpdatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('preserva sinopse ausente como null', () => {
    const details = createMovieDetails();
    details.overview = null;

    const input = createInputFromTmdbMovie(details, 'WATCHING');

    expect(input.overview).toBeNull();
    expect(input.status).toBe('WATCHING');
  });
});

describe('importação de séries do TMDB', () => {
  it('preserva a temporada 0 e ordena numericamente (0 antes de 1..N)', () => {
    const seasons = toGeneratedSeasonsFromBundle(createBundle());

    expect(seasons.map((season) => season.seasonNumber)).toEqual([0, 1, 2]);
    expect(seasons[0]).toMatchObject({ seasonNumber: 0, name: 'Especiais' });
    expect(seasons[0]?.episodes[0]).toMatchObject({
      episodeNumber: 1,
      name: 'Bastidores',
      stillPath: '/special.jpg',
    });
  });

  it('preserva sinopses ausentes como null', () => {
    const seasons = toGeneratedSeasonsFromBundle(createBundle());

    expect(seasons[1]?.overview).toBeNull();
    expect(seasons[1]?.episodes[0]?.overview).toBeNull();
    expect(seasons[0]?.overview).toBe('Conteúdo extra');
  });

  it('não conta a temporada 0 em totalSeasons ao criar a série', () => {
    const input = createInputFromTmdbSeries(createBundle(), 'WATCHING');

    expect(input.totalSeasons).toBe(2);
    expect(input.imdbId).toBe('tt0903747');
    expect(input.seasons?.map((season) => season.seasonNumber)).toEqual([0, 1, 2]);
  });

  it('usa o total de temporadas do TMDB quando não há temporadas regulares', () => {
    const bundle = createBundle();
    bundle.seasons = bundle.seasons.filter((season) => season.seasonNumber === 0);
    bundle.media.totalSeasons = 4;

    const input = createInputFromTmdbSeries(bundle, 'WATCHING');
    expect(input.totalSeasons).toBe(4);
    expect(input.seasons).toHaveLength(1);
  });
});
