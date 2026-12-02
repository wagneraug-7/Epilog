import {
  createMediaItem,
  getMediaItem,
  updateMediaStatus,
} from '@/database/repositories/mediaRepository';
import {
  getSeasonsWithProgress,
  getSeriesEpisodes,
  setEpisodeWatched,
} from '@/database/repositories/seriesRepository';
import {
  exportBackup,
  importBackup,
  importBackupFromJson,
  serializeBackup,
} from '@/services/backup/backupService';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  BackupValidationError,
} from '@/services/backup/types';
import { validateBackup } from '@/services/backup/validation';
import { createMigratedDatabase } from '@/database/__tests__/support/nodeDatabase';
import type { NodeTestDatabase } from '@/database/__tests__/support/nodeDatabase';
import type { SqlExecutor } from '@/database/executor';

interface SeedResult {
  movieId: number;
  seriesId: number;
}

async function seedLibrary(db: NodeTestDatabase): Promise<SeedResult> {
  const movieId = await createMediaItem(db, {
    tmdbId: 603,
    mediaType: 'movie',
    title: 'Matrix',
    releaseYear: 1999,
    overview: 'Um hacker descobre a verdade.',
    genres: ['Ação', 'Ficção científica'],
    runtime: 136,
    status: 'PLANNED',
  });
  await updateMediaStatus(db, movieId, 'COMPLETED', {
    completedAt: '2024-04-01T12:00:00.000Z',
  });

  const seriesId = await createMediaItem(db, {
    tmdbId: 1396,
    mediaType: 'series',
    title: 'Breaking Bad',
    releaseYear: 2008,
    status: 'WATCHING',
    productionStatus: 'Ended',
    seasons: [
      {
        seasonNumber: 1,
        name: 'Temporada 1',
        episodes: [
          { episodeNumber: 1, name: 'Piloto' },
          { episodeNumber: 2, name: 'Gato no saco' },
        ],
      },
      {
        seasonNumber: 2,
        name: 'Temporada 2',
        episodes: [{ episodeNumber: 1, name: 'Retorno' }],
      },
    ],
  });

  const [season] = await getSeasonsWithProgress(db, seriesId);
  const episodes = await getSeriesEpisodes(db, seriesId);
  await setEpisodeWatched(db, episodes[0]!.id, true, '2024-02-02T20:00:00.000Z');
  expect(season?.id).toBeTruthy();

  return { movieId, seriesId };
}

describe('backup', () => {
  it('exporta toda a biblioteca no formato versionado', async () => {
    const db = await createMigratedDatabase();
    try {
      await seedLibrary(db);
      const backup = await exportBackup(db, '1.0.0');

      expect(backup.format).toBe(BACKUP_FORMAT);
      expect(backup.version).toBe(BACKUP_VERSION);
      expect(backup.app).toBe('Epilog');
      expect(backup.items).toHaveLength(2);

      const movie = backup.items.find((item) => item.mediaType === 'movie');
      expect(movie?.status).toBe('COMPLETED');
      expect(movie?.completedAt).toBe('2024-04-01T12:00:00.000Z');

      const series = backup.items.find((item) => item.mediaType === 'series');
      expect(series?.seasons).toHaveLength(2);
      const episode = series?.seasons[0]?.episodes[0];
      expect(episode?.watched).toBe(true);
      expect(episode?.watchedAt).toBe('2024-02-02T20:00:00.000Z');
    } finally {
      db.close();
    }
  });

  it('importa o backup em um banco vazio preservando histórico', async () => {
    const source = await createMigratedDatabase();
    const target = await createMigratedDatabase();
    try {
      await seedLibrary(source);
      const backup = await exportBackup(source, '1.0.0');
      const summary = await importBackup(target, backup);

      expect(summary.importedItems).toBe(2);
      expect(summary.mergedItems).toBe(0);
      expect(summary.restoredEpisodes).toBe(0);

      const movie = await target.getFirstAsync<{ id: number; status: string; completed_at: string }>(
        "SELECT id, status, completed_at FROM media_items WHERE title = 'Matrix'"
      );
      expect(movie?.status).toBe('COMPLETED');
      expect(movie?.completed_at).toBe('2024-04-01T12:00:00.000Z');

      const series = await target.getFirstAsync<{ id: number }>(
        "SELECT id FROM media_items WHERE title = 'Breaking Bad'"
      );
      const episodes = await getSeriesEpisodes(target, series!.id);
      expect(episodes).toHaveLength(3);
      expect(episodes[0]?.watched).toBe(true);
      expect(episodes[0]?.watchedAt).toBe('2024-02-02T20:00:00.000Z');
      expect(episodes[1]?.watched).toBe(false);
    } finally {
      source.close();
      target.close();
    }
  });

  it('faz ida e volta por JSON', async () => {
    const source = await createMigratedDatabase();
    const target = await createMigratedDatabase();
    try {
      await seedLibrary(source);
      const backup = await exportBackup(source, '1.0.0');
      const summary = await importBackupFromJson(target, serializeBackup(backup));
      expect(summary.importedItems).toBe(2);

      const count = await target.getFirstAsync<{ total: number }>(
        'SELECT COUNT(*) AS total FROM media_items'
      );
      expect(count?.total).toBe(2);
    } finally {
      source.close();
      target.close();
    }
  });

  it('mescla backup em títulos existentes sem desmarcar episódios', async () => {
    const source = await createMigratedDatabase();
    const target = await createMigratedDatabase();
    try {
      await seedLibrary(source);
      const backup = await exportBackup(source, '1.0.0');

      const existingId = await createMediaItem(target, {
        tmdbId: 1396,
        mediaType: 'series',
        title: 'Breaking Bad',
        releaseYear: 2008,
        status: 'PAUSED',
        seasons: [
          {
            seasonNumber: 1,
            episodes: [
              { episodeNumber: 1, name: 'Piloto' },
              { episodeNumber: 2, name: 'Gato no saco' },
              { episodeNumber: 4, name: 'Extra' },
            ],
          },
        ],
      });
      const targetEpisodes = await getSeriesEpisodes(target, existingId);
      await setEpisodeWatched(target, targetEpisodes[2]!.id, true, '2023-01-01T00:00:00.000Z');

      const summary = await importBackup(target, backup);
      expect(summary.mergedItems).toBe(1);
      expect(summary.restoredEpisodes).toBeGreaterThan(0);
      expect(summary.restoredSeasons).toBe(1);

      const media = await getMediaItem(target, existingId);
      expect(media?.status).toBe('PAUSED');

      const episodes = await getSeriesEpisodes(target, existingId);
      expect(episodes.find((episode) => episode.episodeNumber === 1)?.watched).toBe(true);
      expect(episodes.find((episode) => episode.episodeNumber === 1)?.watchedAt).toBe(
        '2024-02-02T20:00:00.000Z'
      );
      expect(episodes.find((episode) => episode.episodeNumber === 4)?.watched).toBe(true);
      expect(episodes.find((episode) => episode.episodeNumber === 4)?.watchedAt).toBe(
        '2023-01-01T00:00:00.000Z'
      );

      const mediaCount = await target.getFirstAsync<{ total: number }>(
        'SELECT COUNT(*) AS total FROM media_items'
      );
      expect(mediaCount?.total).toBe(2);
    } finally {
      source.close();
      target.close();
    }
  });

  it('é idempotente ao importar o mesmo backup duas vezes', async () => {
    const source = await createMigratedDatabase();
    const target = await createMigratedDatabase();
    try {
      await seedLibrary(source);
      const backup = await exportBackup(source, '1.0.0');
      await importBackup(target, backup);
      const second = await importBackup(target, backup);

      expect(second.importedItems).toBe(0);
      expect(second.mergedItems).toBe(2);
      const count = await target.getFirstAsync<{ total: number }>(
        'SELECT COUNT(*) AS total FROM media_items'
      );
      expect(count?.total).toBe(2);
    } finally {
      source.close();
      target.close();
    }
  });

  it('rejeita backups inválidos antes de escrever', async () => {
    expect(() => validateBackup({ format: 'outro', version: 1, items: [] })).toThrow(
      BackupValidationError
    );
    expect(() =>
      validateBackup({ format: BACKUP_FORMAT, version: 99, items: [] })
    ).toThrow(/mais nova/);
    expect(() =>
      validateBackup({
        format: BACKUP_FORMAT,
        version: 1,
        items: [
          {
            mediaType: 'movie',
            title: 'Filme',
            status: 'WATCHING',
            seasons: [],
          },
          {
            mediaType: 'series',
            title: 'Série',
            status: 'WATCHING',
            seasons: [{ seasonNumber: 1, episodes: [{ episodeNumber: 1, watched: 'sim' }] }],
          },
        ],
      })
    ).toThrow(/booleano/);
  });

  it('rejeita JSON inválido', async () => {
    const db = await createMigratedDatabase();
    try {
      await expect(importBackupFromJson(db, 'não é json')).rejects.toBeInstanceOf(
        BackupValidationError
      );
    } finally {
      db.close();
    }
  });

  it('faz rollback completo quando a importação falha no meio', async () => {
    const source = await createMigratedDatabase();
    const target = await createMigratedDatabase();
    try {
      await seedLibrary(source);
      const backup = await exportBackup(source, '1.0.0');

      let inserts = 0;
      const failingDb: SqlExecutor = {
        execAsync: target.execAsync.bind(target),
        getAllAsync: target.getAllAsync.bind(target),
        getFirstAsync: target.getFirstAsync.bind(target),
        withTransactionAsync: target.withTransactionAsync.bind(target),
        runAsync: async (sql, params) => {
          if (sql.includes('INSERT INTO media_items')) {
            inserts += 1;
            if (inserts === 2) throw new Error('falha simulada na importação');
          }
          return target.runAsync(sql, params);
        },
      };

      await expect(importBackup(failingDb, backup)).rejects.toThrow(
        'falha simulada na importação'
      );

      const mediaCount = await target.getFirstAsync<{ total: number }>(
        'SELECT COUNT(*) AS total FROM media_items'
      );
      const seasonCount = await target.getFirstAsync<{ total: number }>(
        'SELECT COUNT(*) AS total FROM seasons'
      );
      const episodeCount = await target.getFirstAsync<{ total: number }>(
        'SELECT COUNT(*) AS total FROM episodes'
      );
      expect(mediaCount?.total).toBe(0);
      expect(seasonCount?.total).toBe(0);
      expect(episodeCount?.total).toBe(0);
    } finally {
      source.close();
      target.close();
    }
  });
});
