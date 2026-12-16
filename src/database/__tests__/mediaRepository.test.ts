import {
  createMediaItem,
  deleteMediaItem,
  findMediaByTmdbId,
  getContinueWatching,
  getLibraryCounts,
  getMediaItem,
  getMediaItemWithProgress,
  getNextEpisodes,
  getRecentlyAdded,
  listMediaWithProgress,
  updateMediaReview,
  updateMediaStatus,
} from '@/database/repositories/mediaRepository';
import {
  getSeasonEpisodes,
  setEpisodeWatched,
  updateEpisode,
} from '@/database/repositories/seriesRepository';
import { createMigratedDatabase } from './support/nodeDatabase';
import type { NodeTestDatabase } from './support/nodeDatabase';

async function createMovie(
  db: NodeTestDatabase,
  title: string,
  options: {
    releaseYear?: number;
    status?: 'PLANNED' | 'WATCHING' | 'COMPLETED' | 'PAUSED' | 'DROPPED' | 'REWATCHING';
    tmdbId?: number | null;
    dateAdded?: string;
  } = {}
): Promise<number> {
  return createMediaItem(db, {
    mediaType: 'movie',
    title,
    releaseYear: options.releaseYear ?? 2000,
    status: options.status ?? 'PLANNED',
    tmdbId: options.tmdbId ?? null,
    dateAdded: options.dateAdded,
  });
}

async function createSeries(
  db: NodeTestDatabase,
  title: string,
  options: {
    status?: 'PLANNED' | 'WATCHING' | 'COMPLETED' | 'PAUSED' | 'DROPPED' | 'REWATCHING';
    originalTitle?: string | null;
    tmdbId?: number | null;
    dateAdded?: string;
  } = {}
): Promise<number> {
  return createMediaItem(db, {
    mediaType: 'series',
    title,
    originalTitle: options.originalTitle ?? null,
    releaseYear: 2008,
    status: options.status ?? 'WATCHING',
    tmdbId: options.tmdbId ?? null,
    dateAdded: options.dateAdded,
    seasons: [
      {
        seasonNumber: 1,
        name: 'Temporada 1',
        episodes: [
          { episodeNumber: 1, name: 'Piloto', airDate: '2000-01-01' },
          { episodeNumber: 2, name: 'Segundo', airDate: '2000-01-08' },
          { episodeNumber: 3, name: 'Futuro', airDate: '2999-01-01' },
        ],
      },
    ],
  });
}

describe('repositório de mídia', () => {
  let db: NodeTestDatabase;

  beforeEach(async () => {
    db = await createMigratedDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('atualiza status de filme e controla data de conclusão', async () => {
    const id = await createMovie(db, 'Cidade de Deus', { releaseYear: 2002 });

    let movie = await getMediaItem(db, id);
    expect(movie?.status).toBe('PLANNED');
    expect(movie?.completedAt).toBeNull();
    expect(movie?.lastWatchedAt).toBeNull();

    await updateMediaStatus(db, id, 'COMPLETED');
    movie = await getMediaItem(db, id);
    expect(movie?.status).toBe('COMPLETED');
    expect(movie?.completedAt).toBeTruthy();
    expect(movie?.lastWatchedAt).toBeTruthy();

    await updateMediaStatus(db, id, 'WATCHING');
    movie = await getMediaItem(db, id);
    expect(movie?.status).toBe('WATCHING');
    expect(movie?.completedAt).toBeNull();
    expect(movie?.lastWatchedAt).toBeNull();
  });

  it('filtra por tipo, status e busca por título ou título original', async () => {
    await createMovie(db, 'Cidade de Deus', { releaseYear: 2002, status: 'COMPLETED' });
    await createMovie(db, 'Central do Brasil', { releaseYear: 1998, status: 'PLANNED' });
    await createSeries(db, 'Breaking Bad', {
      originalTitle: 'Breaking Bad',
      status: 'WATCHING',
    });

    const movies = await listMediaWithProgress(db, { mediaTypes: ['movie'] });
    expect(movies.map((item) => item.title).sort()).toEqual([
      'Central do Brasil',
      'Cidade de Deus',
    ]);

    const completed = await listMediaWithProgress(db, { statuses: ['COMPLETED'] });
    expect(completed).toHaveLength(1);
    expect(completed[0]?.title).toBe('Cidade de Deus');

    expect((await listMediaWithProgress(db, { search: 'cidade' })).map((i) => i.title)).toEqual([
      'Cidade de Deus',
    ]);
    expect((await listMediaWithProgress(db, { search: 'BRASIL' })).map((i) => i.title)).toEqual([
      'Central do Brasil',
    ]);
    expect((await listMediaWithProgress(db, { search: 'breaking' })).map((i) => i.title)).toEqual([
      'Breaking Bad',
    ]);
    expect(await listMediaWithProgress(db, { search: 'inexistente' })).toHaveLength(0);
  });

  it('ordena por título respeitando acentos do português', async () => {
    await createMovie(db, 'Órbita');
    await createMovie(db, 'O Auto da Compadecida');
    await createMovie(db, 'Zuzu');

    const items = await listMediaWithProgress(db, { sort: 'title' });
    expect(items.map((item) => item.title)).toEqual([
      'O Auto da Compadecida',
      'Órbita',
      'Zuzu',
    ]);
  });

  it('conta títulos por tipo e por status', async () => {
    await createMovie(db, 'Filme A', { status: 'COMPLETED' });
    await createMovie(db, 'Filme B', { status: 'PLANNED' });
    await createSeries(db, 'Série A', { status: 'WATCHING' });
    await createSeries(db, 'Série B', { status: 'WATCHING' });

    const counts = await getLibraryCounts(db);
    expect(counts).toEqual({
      total: 4,
      movies: 2,
      series: 2,
      byStatus: {
        PLANNED: 1,
        WATCHING: 2,
        COMPLETED: 1,
        PAUSED: 0,
        DROPPED: 0,
        REWATCHING: 0,
      },
    });
  });

  it('lista apenas séries em andamento em "continuar assistindo"', async () => {
    await createMovie(db, 'Filme em andamento', { status: 'WATCHING' });
    const seriesId = await createSeries(db, 'Série em andamento', { status: 'WATCHING' });

    const items = await getContinueWatching(db);
    expect(items).toHaveLength(1);
    expect(items[0]?.id).toBe(seriesId);
    expect(items[0]?.mediaType).toBe('series');
  });

  it('retorna o próximo episódio exibido e ignora episódios futuros', async () => {
    const seriesId = await createSeries(db, 'Série com episódios');
    const seasonEpisodes = await getSeasonEpisodes(db, (
      await db.getFirstAsync<{ id: number }>('SELECT id FROM seasons WHERE media_item_id = ?', [
        seriesId,
      ])
    )?.id ?? 0);
    const first = seasonEpisodes.find((episode) => episode.episodeNumber === 1);
    expect(first).toBeTruthy();
    await setEpisodeWatched(db, first!.id, true);

    let next = await getNextEpisodes(db);
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({
      mediaItemId: seriesId,
      seasonNumber: 1,
      episodeNumber: 2,
      watchedEpisodes: 1,
      totalEpisodes: 3,
    });

    const second = seasonEpisodes.find((episode) => episode.episodeNumber === 2);
    await setEpisodeWatched(db, second!.id, true);

    next = await getNextEpisodes(db);
    expect(next).toHaveLength(0);
  });

  it('não lista séries planejadas em próximos episódios', async () => {
    await createSeries(db, 'Série planejada', { status: 'PLANNED' });
    expect(await getNextEpisodes(db)).toHaveLength(0);
  });

  it('ignora a temporada 0 ao escolher o próximo episódio', async () => {
    const seriesId = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Série com especiais',
      status: 'WATCHING',
      seasons: [
        {
          seasonNumber: 0,
          name: 'Especiais',
          episodes: [{ episodeNumber: 1, name: 'Bastidores', airDate: '2000-01-01' }],
        },
        {
          seasonNumber: 1,
          name: 'Temporada 1',
          episodes: [
            { episodeNumber: 1, name: 'Piloto', airDate: '2000-02-01' },
            { episodeNumber: 2, name: 'Segundo', airDate: '2000-02-08' },
          ],
        },
      ],
    });

    const specials = await db.getFirstAsync<{ id: number }>(
      'SELECT id FROM seasons WHERE media_item_id = ? AND season_number = 0',
      [seriesId]
    );
    const regular = await db.getFirstAsync<{ id: number }>(
      'SELECT id FROM seasons WHERE media_item_id = ? AND season_number = 1',
      [seriesId]
    );

    let next = await getNextEpisodes(db);
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({
      mediaItemId: seriesId,
      seasonNumber: 1,
      episodeNumber: 1,
      watchedEpisodes: 0,
      totalEpisodes: 2,
    });

    const regularEpisodes = await getSeasonEpisodes(db, regular!.id);
    for (const episode of regularEpisodes) {
      await setEpisodeWatched(db, episode.id, true);
    }

    expect(await getNextEpisodes(db)).toHaveLength(0);

    const specialEpisodes = await getSeasonEpisodes(db, specials!.id);
    expect(specialEpisodes[0]?.watched).toBe(false);
  });

  it('carrega o título com contagem de episódios e assistidos', async () => {
    const seriesId = await createSeries(db, 'Série com progresso');
    const season = await db.getFirstAsync<{ id: number }>(
      'SELECT id FROM seasons WHERE media_item_id = ?',
      [seriesId]
    );
    const episodes = await getSeasonEpisodes(db, season!.id);
    await setEpisodeWatched(db, episodes[0]!.id, true);

    const item = await getMediaItemWithProgress(db, seriesId);
    expect(item).toMatchObject({
      id: seriesId,
      episodeCount: 3,
      watchedEpisodeCount: 1,
    });

    expect(await getMediaItemWithProgress(db, 999999)).toBeNull();
  });

  it('salva, arredonda e limpa avaliação e anotações do título', async () => {
    const id = await createMovie(db, 'Filme avaliado', { status: 'WATCHING' });

    await updateMediaReview(db, id, {
      userRating: 8.47,
      notes: '  Uma resenha pessoal.  ',
    });

    let movie = await getMediaItem(db, id);
    expect(movie?.userRating).toBe(8.5);
    expect(movie?.notes).toBe('Uma resenha pessoal.');

    await updateMediaReview(db, id, { userRating: 10 });
    movie = await getMediaItem(db, id);
    expect(movie?.userRating).toBe(10);
    expect(movie?.notes).toBe('Uma resenha pessoal.');

    await updateMediaReview(db, id, { userRating: null, notes: null });
    movie = await getMediaItem(db, id);
    expect(movie?.userRating).toBeNull();
    expect(movie?.notes).toBeNull();
  });

  it('rejeita avaliações fora da escala de 0,1 a 10,0', async () => {
    const id = await createMovie(db, 'Filme sem nota', { status: 'WATCHING' });

    await expect(updateMediaReview(db, id, { userRating: 0 })).rejects.toThrow(
      /0,1 e 10,0/
    );
    await expect(updateMediaReview(db, id, { userRating: 10.1 })).rejects.toThrow(
      /0,1 e 10,0/
    );
    await expect(updateMediaReview(db, id, { userRating: Number.NaN })).rejects.toThrow(
      /0,1 e 10,0/
    );
    expect((await getMediaItem(db, id))?.userRating).toBeNull();
  });

  it('bloqueia nota e resenha enquanto o título está em “Quero assistir”', async () => {
    const id = await createMovie(db, 'Filme planejado');

    await expect(updateMediaReview(db, id, { userRating: 8 })).rejects.toThrow(
      /assistido/
    );
    await expect(updateMediaReview(db, id, { notes: 'Resenha bloqueada.' })).rejects.toThrow(
      /assistido/
    );

    await updateMediaStatus(db, id, 'WATCHING');
    await updateMediaReview(db, id, { userRating: 8, notes: 'Liberado.' });

    await updateMediaStatus(db, id, 'PLANNED');
    const movie = await getMediaItem(db, id);
    expect(movie).toMatchObject({ userRating: 8, notes: 'Liberado.' });

    await expect(updateMediaReview(db, id, { userRating: 9 })).rejects.toThrow(
      /assistido/
    );
    expect((await getMediaItem(db, id))?.userRating).toBe(8);
  });

  it('calcula a média e a contagem de episódios avaliados da série', async () => {
    const seriesId = await createSeries(db, 'Série avaliada');
    const season = await db.getFirstAsync<{ id: number }>(
      'SELECT id FROM seasons WHERE media_item_id = ?',
      [seriesId]
    );
    const episodes = await getSeasonEpisodes(db, season!.id);

    let item = await getMediaItemWithProgress(db, seriesId);
    expect(item?.episodeAverageRating).toBeNull();
    expect(item?.ratedEpisodeCount).toBe(0);

    await updateEpisode(db, episodes[0]!.id, { userRating: 9 });
    await updateEpisode(db, episodes[1]!.id, { userRating: 7 });

    item = await getMediaItemWithProgress(db, seriesId);
    expect(item?.episodeAverageRating).toBe(8);
    expect(item?.ratedEpisodeCount).toBe(2);

    const listed = (await listMediaWithProgress(db)).find((entry) => entry.id === seriesId);
    expect(listed?.episodeAverageRating).toBe(8);
    expect(listed?.ratedEpisodeCount).toBe(2);

    await updateEpisode(db, episodes[1]!.id, { userRating: null });
    item = await getMediaItemWithProgress(db, seriesId);
    expect(item?.episodeAverageRating).toBe(9);
    expect(item?.ratedEpisodeCount).toBe(1);
  });

  it('ordena adicionados recentemente pela data de cadastro', async () => {
    await createMovie(db, 'Antigo', { dateAdded: '2020-01-01T00:00:00.000Z' });
    const recent = await createMovie(db, 'Recente', { dateAdded: '2024-06-01T00:00:00.000Z' });

    const items = await getRecentlyAdded(db);
    expect(items[0]?.title).toBe('Recente');
    expect(items[0]?.id).toBe(recent);
  });

  it('encontra título pelo identificador do TMDB e respeita o tipo', async () => {
    const movieId = await createMovie(db, 'Filme TMDB', { tmdbId: 550 });
    const seriesId = await createSeries(db, 'Série TMDB', { tmdbId: 1396 });

    expect((await findMediaByTmdbId(db, 'movie', 550))?.id).toBe(movieId);
    expect((await findMediaByTmdbId(db, 'series', 1396))?.id).toBe(seriesId);
    expect(await findMediaByTmdbId(db, 'movie', 1396)).toBeNull();
  });

  it('remove um título da biblioteca', async () => {
    const id = await createMovie(db, 'Filme descartável');
    await deleteMediaItem(db, id);

    expect(await getMediaItem(db, id)).toBeNull();
    expect(await listMediaWithProgress(db)).toHaveLength(0);
  });
});
