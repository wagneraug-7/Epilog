import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  createMediaItem,
  deleteMediaItem,
  DuplicateMediaError,
  getMediaItem,
  getNextEpisodes,
  updateMediaReview,
  updateMediaStatus,
} from '@/database/repositories/mediaRepository';
import {
  DuplicateEpisodeError,
  DuplicateSeasonError,
  addEpisode,
  addSeason,
  deleteEpisode,
  deleteSeason,
  getEpisodeById,
  getSeasonById,
  getSeasonEpisodes,
  getSeasonsWithProgress,
  getSeriesEpisodes,
  refreshSeriesMetadata,
  setEpisodeWatched,
  setPreviousEpisodesWatched,
  setSeasonWatched,
  updateEpisode,
  updateSeason,
} from '@/database/repositories/seriesRepository';
import { getUserVersion, LATEST_DB_VERSION, MIGRATIONS, migrate } from '@/database/migrations';
import { createMigratedDatabase, createNodeDatabase } from './support/nodeDatabase';
import type { NodeTestDatabase } from './support/nodeDatabase';
import type { GeneratedSeason } from '@/types/models';

const SEASON_ONE: GeneratedSeason = {
  seasonNumber: 1,
  name: 'Temporada 1',
  episodes: [
    { episodeNumber: 1, name: 'Piloto', airDate: '2020-01-01' },
    { episodeNumber: 2, name: 'Segundo', airDate: '2020-01-08' },
    { episodeNumber: 3, name: 'Terceiro', airDate: '2020-01-15' },
  ],
};

const SEASON_TWO: GeneratedSeason = {
  seasonNumber: 2,
  name: 'Temporada 2',
  episodes: [
    { episodeNumber: 1, name: 'Retorno', airDate: '2021-01-01' },
    { episodeNumber: 2, name: 'Meio', airDate: '2021-01-08' },
    { episodeNumber: 3, name: 'Fim', airDate: '2021-01-15' },
  ],
};

async function createSeries(
  db: NodeTestDatabase,
  seasons: GeneratedSeason[] = [SEASON_ONE, SEASON_TWO],
  status: 'WATCHING' | 'PLANNED' | 'COMPLETED' = 'WATCHING'
): Promise<number> {
  return createMediaItem(db, {
    tmdbId: 1396,
    mediaType: 'series',
    title: 'Breaking Bad',
    originalTitle: 'Breaking Bad',
    releaseYear: 2008,
    status,
    productionStatus: 'Returning Series',
    seasons,
  });
}

describe('repositório de séries', () => {
  let db: NodeTestDatabase;

  beforeEach(async () => {
    db = await createMigratedDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('marca e desmarca um episódio atualizando o progresso e as datas', async () => {
    const mediaId = await createSeries(db);
    const [season] = await getSeasonsWithProgress(db, mediaId);
    const episodes = await getSeasonEpisodes(db, season!.id);

    await setEpisodeWatched(db, episodes[0]!.id, true, '2024-03-01T20:30:00.000Z');

    const watchedEpisode = await getEpisodeById(db, episodes[0]!.id);
    expect(watchedEpisode?.watched).toBe(true);
    expect(watchedEpisode?.watchedAt).toBe('2024-03-01T20:30:00.000Z');

    const seasonsAfter = await getSeasonsWithProgress(db, mediaId);
    expect(seasonsAfter[0]?.watchedEpisodeCount).toBe(1);

    const media = await getMediaItem(db, mediaId);
    expect(media?.lastWatchedAt).toBe('2024-03-01T20:30:00.000Z');

    await setEpisodeWatched(db, episodes[0]!.id, false);
    const unwatched = await getEpisodeById(db, episodes[0]!.id);
    expect(unwatched?.watched).toBe(false);
    expect(unwatched?.watchedAt).toBeNull();

    const mediaAfter = await getMediaItem(db, mediaId);
    expect(mediaAfter?.lastWatchedAt).toBeNull();
  });

  it('desmarcar um episódio não altera o estado dos demais', async () => {
    const mediaId = await createSeries(db);
    const [season] = await getSeasonsWithProgress(db, mediaId);
    const episodes = await getSeasonEpisodes(db, season!.id);

    await setEpisodeWatched(db, episodes[0]!.id, true);
    await setEpisodeWatched(db, episodes[1]!.id, true);
    await setEpisodeWatched(db, episodes[1]!.id, false);

    const after = await getSeasonEpisodes(db, season!.id);
    expect(after.map((episode) => episode.watched)).toEqual([true, false, false]);
  });

  it('marca uma temporada inteira preservando datas já registradas', async () => {
    const mediaId = await createSeries(db);
    const [season] = await getSeasonsWithProgress(db, mediaId);
    const episodes = await getSeasonEpisodes(db, season!.id);

    await setEpisodeWatched(db, episodes[0]!.id, true, '2020-06-01T12:00:00.000Z');
    await setSeasonWatched(db, season!.id, true, '2024-06-01T12:00:00.000Z');

    const after = await getSeasonEpisodes(db, season!.id);
    expect(after.every((episode) => episode.watched)).toBe(true);
    expect(after[0]?.watchedAt).toBe('2020-06-01T12:00:00.000Z');
    expect(after[1]?.watchedAt).toBe('2024-06-01T12:00:00.000Z');

    await setSeasonWatched(db, season!.id, false);
    const cleared = await getSeasonEpisodes(db, season!.id);
    expect(cleared.every((episode) => !episode.watched && episode.watchedAt === null)).toBe(true);
  });

  it('marca e desmarca episódios anteriores ao episódio alvo', async () => {
    const mediaId = await createSeries(db);
    const seasons = await getSeasonsWithProgress(db, mediaId);
    const targetSeason = seasons[1]!;

    const changes = await setPreviousEpisodesWatched(db, mediaId, 2, 2, true);
    expect(changes).toBe(4);

    const allEpisodes = await getSeriesEpisodes(db, mediaId);
    const watchedKeys = allEpisodes
      .filter((episode) => episode.watched)
      .map((episode) => `${episode.seasonNumber}x${episode.episodeNumber}`);
    expect(watchedKeys).toEqual(['1x1', '1x2', '1x3', '2x1']);

    const targetEpisodes = await getSeasonEpisodes(db, targetSeason.id);
    expect(targetEpisodes[1]?.watched).toBe(false);

    await setPreviousEpisodesWatched(db, mediaId, 2, 2, false);
    const cleared = await getSeriesEpisodes(db, mediaId);
    expect(cleared.some((episode) => episode.watched)).toBe(false);
  });

  it('calcula o progresso geral e o próximo episódio', async () => {
    const mediaId = await createSeries(db);
    const [season] = await getSeasonsWithProgress(db, mediaId);
    const episodes = await getSeasonEpisodes(db, season!.id);

    await setEpisodeWatched(db, episodes[0]!.id, true);
    await setEpisodeWatched(db, episodes[1]!.id, true);

    const next = await getNextEpisodes(db);
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({
      mediaItemId: mediaId,
      seasonNumber: 1,
      episodeNumber: 3,
      watchedEpisodes: 2,
      totalEpisodes: 6,
    });
  });

  it('não retorna próximo episódio para séries fora de "assistindo"', async () => {
    const mediaId = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Série planejada',
      status: 'PLANNED',
      seasons: [SEASON_ONE],
    });
    expect(await getNextEpisodes(db)).toHaveLength(0);
    expect(mediaId).toBeGreaterThan(0);
  });

  it('preserva o histórico de episódios ao alterar o status', async () => {
    const mediaId = await createSeries(db);
    const [season] = await getSeasonsWithProgress(db, mediaId);
    const episodes = await getSeasonEpisodes(db, season!.id);
    await setEpisodeWatched(db, episodes[0]!.id, true, '2024-01-01T10:00:00.000Z');

    await updateMediaStatus(db, mediaId, 'PAUSED');
    expect((await getSeriesEpisodes(db, mediaId))[0]?.watched).toBe(true);

    await updateMediaStatus(db, mediaId, 'COMPLETED');
    const media = await getMediaItem(db, mediaId);
    expect(media?.status).toBe('COMPLETED');
    expect(media?.completedAt).toBeTruthy();
    expect((await getSeriesEpisodes(db, mediaId))[0]?.watched).toBe(true);
  });

  it('atualiza metadados sem apagar episódios assistidos', async () => {
    const mediaId = await createSeries(db);
    const [season] = await getSeasonsWithProgress(db, mediaId);
    const episodes = await getSeasonEpisodes(db, season!.id);
    await setEpisodeWatched(db, episodes[0]!.id, true, '2024-02-02T18:00:00.000Z');

    await refreshSeriesMetadata(db, mediaId, {
      title: 'Breaking Bad (remasterizada)',
      overview: 'Nova sinopse',
      productionStatus: 'Ended',
      genres: ['Drama', 'Crime'],
      seasons: [
        {
          seasonNumber: 1,
          name: 'Temporada 1 (nova)',
          episodes: [
            { episodeNumber: 1, name: 'Piloto (novo)' },
            { episodeNumber: 3, name: 'Terceiro' },
          ],
        },
        {
          seasonNumber: 2,
          name: 'Temporada 2',
          episodes: [{ episodeNumber: 1, name: 'Retorno' }],
        },
      ],
    });

    const media = await getMediaItem(db, mediaId);
    expect(media?.title).toBe('Breaking Bad (remasterizada)');
    expect(media?.status).toBe('WATCHING');
    expect(media?.productionStatus).toBe('Ended');
    expect(media?.genres).toEqual(['Drama', 'Crime']);

    const afterSeasons = await getSeasonsWithProgress(db, mediaId);
    expect(afterSeasons).toHaveLength(2);

    const seasonOneEpisodes = await getSeasonEpisodes(db, afterSeasons[0]!.id);
    expect(seasonOneEpisodes.map((episode) => episode.episodeNumber)).toEqual([1, 3]);
    expect(seasonOneEpisodes[0]?.watched).toBe(true);
    expect(seasonOneEpisodes[0]?.watchedAt).toBe('2024-02-02T18:00:00.000Z');
    expect(seasonOneEpisodes[0]?.name).toBe('Piloto (novo)');
  });

  it('mantém episódio assistido que saiu dos metadados do TMDB', async () => {
    const mediaId = await createSeries(db);
    const [season] = await getSeasonsWithProgress(db, mediaId);
    const episodes = await getSeasonEpisodes(db, season!.id);
    await setEpisodeWatched(db, episodes[1]!.id, true, '2024-01-01T00:00:00.000Z');

    await refreshSeriesMetadata(db, mediaId, {
      seasons: [
        {
          seasonNumber: 1,
          episodes: [{ episodeNumber: 1, name: 'Piloto' }],
        },
      ],
    });

    const remaining = await getSeriesEpisodes(db, mediaId);
    expect(remaining.find((episode) => episode.episodeNumber === 2)?.watched).toBe(true);
    expect(remaining.find((episode) => episode.episodeNumber === 3)).toBeUndefined();
  });

  it('permite adicionar, editar e remover temporadas e episódios manuais', async () => {
    const mediaId = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Série manual',
      status: 'WATCHING',
      isManual: true,
      seasons: [SEASON_ONE],
    });

    const seasonId = await addSeason(db, mediaId, { name: 'Temporada extra' });
    const season = await getSeasonsWithProgress(db, mediaId);
    expect(season).toHaveLength(2);
    expect(season[1]?.seasonNumber).toBe(2);

    const episodeId = await addEpisode(db, seasonId, { episodeNumber: 1, name: 'Extra 1' });
    const episode = await getEpisodeById(db, episodeId);
    expect(episode?.name).toBe('Extra 1');

    await expect(addEpisode(db, seasonId, { episodeNumber: 1, name: 'Duplicado' })).rejects.toBeInstanceOf(
      DuplicateEpisodeError
    );

    await updateSeason(db, seasonId, { name: 'Renomeada' });
    await updateEpisode(db, episodeId, { name: 'Episódio renomeado' });
    expect((await getSeasonById(db, seasonId))?.name).toBe('Renomeada');
    expect((await getEpisodeById(db, episodeId))?.name).toBe('Episódio renomeado');

    await deleteEpisode(db, episodeId);
    expect(await getEpisodeById(db, episodeId)).toBeNull();

    await deleteSeason(db, seasonId);
    expect((await getSeasonsWithProgress(db, mediaId)).length).toBe(1);
  });

  it('cria a temporada 0 (especiais) e bloqueia temporadas duplicadas', async () => {
    const mediaId = await createSeries(db);
    expect((await getMediaItem(db, mediaId))?.totalSeasons).toBe(2);

    const specialsId = await addSeason(db, mediaId, { seasonNumber: 0 });
    const specials = await getSeasonById(db, specialsId);
    expect(specials).toMatchObject({ seasonNumber: 0, name: 'Especiais' });

    const seasons = await getSeasonsWithProgress(db, mediaId);
    expect(seasons.map((season) => season.seasonNumber)).toEqual([0, 1, 2]);
    expect((await getMediaItem(db, mediaId))?.totalSeasons).toBe(2);

    await expect(addSeason(db, mediaId, { seasonNumber: 0 })).rejects.toBeInstanceOf(
      DuplicateSeasonError
    );
    await expect(addSeason(db, mediaId, { seasonNumber: 1 })).rejects.toBeInstanceOf(
      DuplicateSeasonError
    );
    expect(await getSeasonsWithProgress(db, mediaId)).toHaveLength(3);
  });

  it('importa especiais pelo refresh e preserva o histórico da temporada 0', async () => {
    const mediaId = await createSeries(db, [SEASON_ONE]);

    await refreshSeriesMetadata(db, mediaId, {
      seasons: [
        {
          seasonNumber: 0,
          name: 'Especiais',
          episodes: [
            { episodeNumber: 1, name: 'Bastidores' },
            { episodeNumber: 2, name: 'Entrevista' },
          ],
        },
        SEASON_ONE,
      ],
    });

    let specials = (await getSeriesEpisodes(db, mediaId)).filter(
      (episode) => episode.seasonNumber === 0
    );
    expect(specials).toHaveLength(2);
    expect((await getMediaItem(db, mediaId))?.totalSeasons).toBe(1);

    await setEpisodeWatched(db, specials[0]!.id, true);
    await refreshSeriesMetadata(db, mediaId, { seasons: [SEASON_ONE] });

    specials = (await getSeriesEpisodes(db, mediaId)).filter(
      (episode) => episode.seasonNumber === 0
    );
    expect(specials).toHaveLength(2);
    expect(specials.find((episode) => episode.episodeNumber === 1)?.watched).toBe(true);
    expect((await getMediaItem(db, mediaId))?.totalSeasons).toBe(1);
  });

  it('não marca especiais ao usar "marcar anteriores"', async () => {
    const mediaId = await createSeries(db, [SEASON_ONE]);
    await refreshSeriesMetadata(db, mediaId, {
      seasons: [
        {
          seasonNumber: 0,
          episodes: [{ episodeNumber: 1, name: 'Bastidores' }],
        },
        SEASON_ONE,
      ],
    });

    await setPreviousEpisodesWatched(db, mediaId, 1, 3, true);

    const all = await getSeriesEpisodes(db, mediaId);
    expect(all.filter((episode) => episode.seasonNumber === 0).every((episode) => !episode.watched)).toBe(
      true
    );
    expect(
      all
        .filter((episode) => episode.seasonNumber === 1 && episode.episodeNumber < 3)
        .every((episode) => episode.watched)
    ).toBe(true);
  });

  it('remove temporadas e episódios em cascata ao excluir a série', async () => {
    const mediaId = await createSeries(db);
    await deleteMediaItem(db, mediaId);

    const seasons = await db.getFirstAsync<{ total: number }>('SELECT COUNT(*) AS total FROM seasons');
    const episodes = await db.getFirstAsync<{ total: number }>(
      'SELECT COUNT(*) AS total FROM episodes'
    );
    expect(seasons?.total).toBe(0);
    expect(episodes?.total).toBe(0);
  });

  it('mantém os dados persistidos após reabrir o banco', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'epilog-test-'));
    const filename = join(directory, 'epilog.db');

    try {
      const first = await createMigratedDatabase(filename);
      const mediaId = await createSeries(first, [SEASON_ONE]);
      const [season] = await getSeasonsWithProgress(first, mediaId);
      const [episode] = await getSeasonEpisodes(first, season!.id);
      await setEpisodeWatched(first, episode!.id, true, '2024-05-05T12:00:00.000Z');
      first.close();

      const second = await createMigratedDatabase(filename);
      try {
        const media = await getMediaItem(second, mediaId);
        expect(media?.title).toBe('Breaking Bad');
        const episodes = await getSeriesEpisodes(second, mediaId);
        expect(episodes[0]?.watched).toBe(true);
        expect(episodes[0]?.watchedAt).toBe('2024-05-05T12:00:00.000Z');
      } finally {
        second.close();
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('aplica as migrações v2–v7 com as colunas e tabela esperadas', async () => {
    expect(LATEST_DB_VERSION).toBe(7);
    expect(await getUserVersion(db)).toBe(7);

    const columns = await db.getAllAsync<{ name: string; type: string }>(
      'PRAGMA table_info(episodes)'
    );
    const byName = new Map(columns.map((column) => [column.name, column.type]));

    expect(byName.get('user_rating')).toBe('REAL');
    expect(byName.get('notes')).toBe('TEXT');
    expect(byName.get('imdb_rating')).toBe('REAL');

    const mediaColumns = await db.getAllAsync<{ name: string; type: string }>(
      'PRAGMA table_info(media_items)'
    );
    const mediaByName = new Map(
      mediaColumns.map((column) => [column.name, column.type])
    );
    expect(mediaByName.get('user_rating')).toBe('REAL');
    expect(mediaByName.get('notes')).toBe('TEXT');
    expect(mediaByName.get('imdb_id')).toBe('TEXT');
    expect(mediaByName.get('imdb_rating')).toBe('REAL');
    expect(mediaByName.get('watch_providers_json')).toBe('TEXT');
    expect(mediaByName.get('rewatch_count')).toBe('INTEGER');

    const cacheTable = await db.getFirstAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'external_recommendations_cache'"
    );
    expect(cacheTable?.name).toBe('external_recommendations_cache');

    const watchColumns = await db.getAllAsync<{ name: string; type: string }>(
      'PRAGMA table_info(watch_history)'
    );
    expect(watchColumns.map((column) => column.name)).toEqual([
      'id',
      'media_item_id',
      'episode_id',
      'watched_at',
      'created_at',
    ]);
  });

  it('atualiza um banco v1 existente sem perder episódios', async () => {
    const legacy = createNodeDatabase();
    try {
      await legacy.execAsync(MIGRATIONS[0]!.statements);
      await legacy.execAsync('PRAGMA user_version = 1');

      const timestamp = '2020-01-01T00:00:00.000Z';
      const media = await legacy.runAsync(
        `INSERT INTO media_items (media_type, title, date_added, last_activity_at, created_at, updated_at)
         VALUES ('series', 'Série legada', ?, ?, ?, ?)`,
        [timestamp, timestamp, timestamp, timestamp]
      );
      const season = await legacy.runAsync(
        'INSERT INTO seasons (media_item_id, season_number) VALUES (?, 1)',
        [media.lastInsertRowId]
      );
      await legacy.runAsync(
        'INSERT INTO episodes (season_id, episode_number, name) VALUES (?, 1, ?)',
        [season.lastInsertRowId, 'Episódio legado']
      );

      expect(await migrate(legacy)).toBe(7);

      const episode = await legacy.getFirstAsync<{
        name: string;
        user_rating: number | null;
        notes: string | null;
      }>('SELECT name, user_rating, notes FROM episodes');

      expect(episode).toEqual({
        name: 'Episódio legado',
        user_rating: null,
        notes: null,
      });
      expect(await getUserVersion(legacy)).toBe(7);
    } finally {
      legacy.close();
    }
  });

  it('migra da v6 para a v7 preservando títulos, temporadas e episódios', async () => {
    const legacy = createNodeDatabase();
    try {
      for (const migration of MIGRATIONS.slice(0, 6)) {
        await legacy.execAsync(migration.statements);
      }
      await legacy.execAsync('PRAGMA user_version = 6');

      const timestamp = '2020-01-01T00:00:00.000Z';
      const media = await legacy.runAsync(
        `INSERT INTO media_items
           (media_type, title, status, date_added, completed_at, last_activity_at, created_at, updated_at)
         VALUES ('series', 'Série na v6', 'COMPLETED', ?, ?, ?, ?, ?)`,
        [timestamp, timestamp, timestamp, timestamp, timestamp]
      );
      const season = await legacy.runAsync(
        'INSERT INTO seasons (media_item_id, season_number) VALUES (?, 1)',
        [media.lastInsertRowId]
      );
      await legacy.runAsync(
        `INSERT INTO episodes (season_id, episode_number, name, watched, watched_at)
         VALUES (?, 1, 'Episódio preservado', 1, ?)`,
        [season.lastInsertRowId, timestamp]
      );

      expect(await migrate(legacy)).toBe(7);
      expect(await getUserVersion(legacy)).toBe(7);

      const migrated = await legacy.getFirstAsync<{
        id: number;
        title: string;
        status: string;
        rewatch_count: number;
      }>('SELECT id, title, status, rewatch_count FROM media_items');

      expect(migrated).toEqual({
        id: media.lastInsertRowId,
        title: 'Série na v6',
        status: 'COMPLETED',
        rewatch_count: 0,
      });

      const counts = await legacy.getFirstAsync<{ seasons: number; episodes: number }>(
        `SELECT (SELECT COUNT(*) FROM seasons) AS seasons,
                (SELECT COUNT(*) FROM episodes) AS episodes`
      );
      expect(counts).toEqual({ seasons: 1, episodes: 1 });

      const watched = await legacy.getFirstAsync<{ watched: number; watched_at: string }>(
        'SELECT watched, watched_at FROM episodes'
      );
      expect(watched).toEqual({ watched: 1, watched_at: timestamp });

      await legacy.runAsync("UPDATE media_items SET status = 'REWATCHING' WHERE id = ?", [
        media.lastInsertRowId,
      ]);
      const updated = await legacy.getFirstAsync<{ status: string }>(
        'SELECT status FROM media_items WHERE id = ?',
        [media.lastInsertRowId]
      );
      expect(updated?.status).toBe('REWATCHING');

      const indexes = await legacy.getAllAsync<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'media_items'"
      );
      const indexNames = indexes.map((index) => index.name);
      expect(indexNames).toEqual(
        expect.arrayContaining(['ux_media_tmdb', 'ux_media_manual_title', 'ix_media_status'])
      );
    } finally {
      legacy.close();
    }
  });

  it('migra para a v4 convertendo notas antigas de episódios para a escala de 10', async () => {
    const legacy = createNodeDatabase();
    try {
      await legacy.execAsync(MIGRATIONS[0]!.statements);
      await legacy.execAsync(MIGRATIONS[1]!.statements);
      await legacy.execAsync(MIGRATIONS[2]!.statements);
      await legacy.execAsync('PRAGMA user_version = 3');

      const timestamp = '2020-01-01T00:00:00.000Z';
      const media = await legacy.runAsync(
        `INSERT INTO media_items (media_type, title, date_added, last_activity_at, created_at, updated_at)
         VALUES ('series', 'Série com notas antigas', ?, ?, ?, ?)`,
        [timestamp, timestamp, timestamp, timestamp]
      );
      const season = await legacy.runAsync(
        'INSERT INTO seasons (media_item_id, season_number) VALUES (?, 1)',
        [media.lastInsertRowId]
      );
      for (const [episodeNumber, rating] of [
        [1, 4.5],
        [2, 3.3],
        [3, 6],
        [4, null],
      ] as const) {
        await legacy.runAsync(
          'INSERT INTO episodes (season_id, episode_number, user_rating) VALUES (?, ?, ?)',
          [season.lastInsertRowId, episodeNumber, rating]
        );
      }

      expect(await migrate(legacy)).toBe(7);
      expect(await getUserVersion(legacy)).toBe(7);

      const ratings = await legacy.getAllAsync<{
        episode_number: number;
        user_rating: number | null;
      }>('SELECT episode_number, user_rating FROM episodes ORDER BY episode_number');

      expect(ratings.map((row) => row.user_rating)).toEqual([9, 6.6, 6, null]);
    } finally {
      legacy.close();
    }
  });

  it('grava, lê e limpa avaliação e anotações de episódios', async () => {
    const mediaId = await createSeries(db);
    const [season] = await getSeasonsWithProgress(db, mediaId);
    const [episode] = await getSeasonEpisodes(db, season!.id);

    await updateEpisode(db, episode!.id, {
      userRating: 4.5,
      notes: 'Melhor episódio da temporada.',
      runtime: 55,
      overview: 'Sinopse revisada.',
    });

    const updated = await getEpisodeById(db, episode!.id);
    expect(updated).toMatchObject({
      userRating: 4.5,
      notes: 'Melhor episódio da temporada.',
      runtime: 55,
      overview: 'Sinopse revisada.',
    });

    await updateEpisode(db, episode!.id, { userRating: null, notes: null });
    const cleared = await getEpisodeById(db, episode!.id);
    expect(cleared?.userRating).toBeNull();
    expect(cleared?.notes).toBeNull();

    await updateEpisode(db, episode!.id, { userRating: 9.47 });
    expect((await getEpisodeById(db, episode!.id))?.userRating).toBe(9.5);

    await expect(
      updateEpisode(db, episode!.id, { userRating: 10.1 })
    ).rejects.toThrow(/0,1 e 10,0/);
    await expect(updateEpisode(db, episode!.id, { userRating: 0 })).rejects.toThrow(
      /0,1 e 10,0/
    );
  });

  it('permite enriquecer episódio de série manual', async () => {
    const mediaId = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Série manual enriquecida',
      status: 'WATCHING',
      isManual: true,
      seasons: [SEASON_ONE],
    });
    const [season] = await getSeasonsWithProgress(db, mediaId);
    const [episode] = await getSeasonEpisodes(db, season!.id);

    await updateEpisode(db, episode!.id, { userRating: 3.5, notes: 'Revisitar depois' });

    const updated = await getEpisodeById(db, episode!.id);
    expect(updated?.userRating).toBe(3.5);
    expect(updated?.notes).toBe('Revisitar depois');
  });

  it('preserva avaliação e anotações ao atualizar metadados do TMDB', async () => {
    const mediaId = await createSeries(db);
    const [seasonOne] = await getSeasonsWithProgress(db, mediaId);
    const episodes = await getSeasonEpisodes(db, seasonOne!.id);

    await updateEpisode(db, episodes[0]!.id, {
      userRating: 5,
      notes: 'Favorito pessoal',
    });
    await updateEpisode(db, episodes[1]!.id, { notes: 'Anotação sem assistir' });

    const seasonTwoEpisode = (await getSeriesEpisodes(db, mediaId)).find(
      (episode) => episode.seasonNumber === 2 && episode.episodeNumber === 1
    );
    expect(seasonTwoEpisode).toBeDefined();
    await updateEpisode(db, seasonTwoEpisode!.id, { userRating: 3 });

    await updateMediaReview(db, mediaId, {
      userRating: 8.5,
      notes: 'Resenha da série',
    });

    await refreshSeriesMetadata(db, mediaId, {
      seasons: [
        {
          seasonNumber: 1,
          name: 'Temporada 1 (nova)',
          episodes: [
            { episodeNumber: 1, name: 'Piloto (novo)' },
            { episodeNumber: 3, name: 'Terceiro' },
          ],
        },
      ],
    });

    const after = await getSeriesEpisodes(db, mediaId);
    const seasonOneAfter = after.filter((episode) => episode.seasonNumber === 1);
    const episodeOne = seasonOneAfter.find((episode) => episode.episodeNumber === 1);
    const episodeTwo = seasonOneAfter.find((episode) => episode.episodeNumber === 2);

    expect(episodeOne?.name).toBe('Piloto (novo)');
    expect(episodeOne?.userRating).toBe(5);
    expect(episodeOne?.notes).toBe('Favorito pessoal');

    expect(episodeTwo?.notes).toBe('Anotação sem assistir');

    const seasonTwoAfter = after.filter((episode) => episode.seasonNumber === 2);
    expect(seasonTwoAfter).toHaveLength(3);
    expect(seasonTwoAfter[0]?.userRating).toBe(3);
    expect((await getSeasonsWithProgress(db, mediaId)).map((s) => s.seasonNumber)).toEqual([1, 2]);

    const mediaAfter = await getMediaItem(db, mediaId);
    expect(mediaAfter?.userRating).toBe(8.5);
    expect(mediaAfter?.notes).toBe('Resenha da série');
  });
});

describe('prevenção de duplicidade', () => {
  let db: NodeTestDatabase;

  beforeEach(async () => {
    db = await createMigratedDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('impede dois filmes manuais com mesmo título e ano', async () => {
    await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Cidade de Deus',
      releaseYear: 2002,
      isManual: true,
    });

    await expect(
      createMediaItem(db, {
        mediaType: 'movie',
        title: 'cidade de deus',
        releaseYear: 2002,
        isManual: true,
      })
    ).rejects.toBeInstanceOf(DuplicateMediaError);
  });

  it('permite mesmo título em anos diferentes', async () => {
    await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Duna',
      releaseYear: 1984,
      isManual: true,
    });
    const id = await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Duna',
      releaseYear: 2021,
      isManual: true,
    });
    expect(id).toBeGreaterThan(0);
  });

  it('impede duplicidade pelo identificador do TMDB', async () => {
    await createMediaItem(db, {
      tmdbId: 603,
      mediaType: 'movie',
      title: 'Matrix',
      releaseYear: 1999,
    });
    await expect(
      createMediaItem(db, {
        tmdbId: 603,
        mediaType: 'movie',
        title: 'Matrix (outro nome)',
        isManual: true,
      })
    ).rejects.toBeInstanceOf(DuplicateMediaError);
  });

  it('impede cadastro manual de título já existente vindo do TMDB', async () => {
    await createMediaItem(db, {
      tmdbId: 1396,
      mediaType: 'series',
      title: 'Breaking Bad',
      releaseYear: 2008,
    });
    await expect(
      createMediaItem(db, {
        mediaType: 'series',
        title: 'breaking bad',
        releaseYear: 2008,
        isManual: true,
      })
    ).rejects.toBeInstanceOf(DuplicateMediaError);
  });
});
