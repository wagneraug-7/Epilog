import {
  createMediaItem,
  getMediaItem,
  updateMediaReview,
  updateMediaStatus,
} from '@/database/repositories/mediaRepository';
import {
  getSeasonsWithProgress,
  getSeriesEpisodes,
  setEpisodeWatched,
  updateEpisode,
} from '@/database/repositories/seriesRepository';
import {
  exportBackup,
  importBackup,
  importBackupFromJson,
  serializeBackup,
} from '@/services/backup/backupService';
import {
  addWatchEntry,
  getEpisodeWatchHistory,
  getMediaWatchHistory,
} from '@/database/repositories/watchHistoryRepository';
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

  it('exporta avaliação e anotações de episódios no backup v4', async () => {
    const source = await createMigratedDatabase();
    const target = await createMigratedDatabase();
    try {
      const { seriesId } = await seedLibrary(source);
      const episodes = await getSeriesEpisodes(source, seriesId);
      await updateEpisode(source, episodes[1]!.id, {
        userRating: 8.5,
        notes: 'Anotação exportada',
      });

      const backup = await exportBackup(source, '1.0.0');
      expect(backup.version).toBe(6);
      expect(backup.version).toBe(BACKUP_VERSION);

      const exported = backup.items
        .find((item) => item.mediaType === 'series')
        ?.seasons[0]?.episodes.find((episode) => episode.episodeNumber === 2);
      expect(exported).toMatchObject({
        userRating: 8.5,
        notes: 'Anotação exportada',
      });

      await importBackup(target, backup);
      const restoredSeries = await target.getFirstAsync<{ id: number }>(
        "SELECT id FROM media_items WHERE title = 'Breaking Bad'"
      );
      const restored = await getSeriesEpisodes(target, restoredSeries!.id);
      const restoredEpisode = restored.find((episode) => episode.episodeNumber === 2);
      expect(restoredEpisode?.userRating).toBe(8.5);
      expect(restoredEpisode?.notes).toBe('Anotação exportada');
    } finally {
      source.close();
      target.close();
    }
  });

  it('exporta e restaura avaliação e anotações do título no backup v4', async () => {
    const source = await createMigratedDatabase();
    const target = await createMigratedDatabase();
    try {
      const { movieId, seriesId } = await seedLibrary(source);
      await updateMediaReview(source, movieId, {
        userRating: 9.5,
        notes: 'Resenha do filme',
      });
      await updateMediaReview(source, seriesId, {
        userRating: 8.8,
        notes: 'Resenha da série',
      });

      const backup = await exportBackup(source, '1.2.0');
      const movie = backup.items.find((item) => item.mediaType === 'movie');
      const series = backup.items.find((item) => item.mediaType === 'series');
      expect(movie).toMatchObject({ userRating: 9.5, notes: 'Resenha do filme' });
      expect(series).toMatchObject({ userRating: 8.8, notes: 'Resenha da série' });

      await importBackup(target, backup);
      const restoredMovie = await target.getFirstAsync<{ id: number }>(
        "SELECT id FROM media_items WHERE title = 'Matrix'"
      );
      const restoredSeries = await target.getFirstAsync<{ id: number }>(
        "SELECT id FROM media_items WHERE title = 'Breaking Bad'"
      );

      expect(await getMediaItem(target, restoredMovie!.id)).toMatchObject({
        userRating: 9.5,
        notes: 'Resenha do filme',
      });
      expect(await getMediaItem(target, restoredSeries!.id)).toMatchObject({
        userRating: 8.8,
        notes: 'Resenha da série',
      });
    } finally {
      source.close();
      target.close();
    }
  });

  it('exporta e restaura a nota IMDb no backup v5', async () => {
    const source = await createMigratedDatabase();
    const target = await createMigratedDatabase();
    try {
      const { movieId } = await seedLibrary(source);
      await source.runAsync(
        "UPDATE media_items SET imdb_id = 'tt0133093', imdb_rating = 8.7 WHERE id = ?",
        [movieId]
      );

      const backup = await exportBackup(source, '1.3.0');
      expect(backup.version).toBe(6);
      const movie = backup.items.find((item) => item.mediaType === 'movie');
      expect(movie).toMatchObject({ imdbId: 'tt0133093', imdbRating: 8.7 });

      await importBackup(target, backup);
      const restored = await target.getFirstAsync<{ id: number }>(
        "SELECT id FROM media_items WHERE title = 'Matrix'"
      );
      expect(await getMediaItem(target, restored!.id)).toMatchObject({
        imdbId: 'tt0133093',
        imdbRating: 8.7,
      });
    } finally {
      source.close();
      target.close();
    }
  });

  it('normaliza imdbId e imdbRating para null em backups v1–v4', () => {
    for (const version of [1, 2, 3, 4]) {
      const normalized = validateBackup({
        format: BACKUP_FORMAT,
        version,
        items: [
          {
            mediaType: 'movie',
            title: `Filme v${version}`,
            status: 'COMPLETED',
            seasons: [],
          },
        ],
      });
      expect(normalized.items[0]).toMatchObject({ imdbId: null, imdbRating: null });
    }
  });

  it('converte notas de episódios de backups v1–v3 para a escala de 10', async () => {
    const target = await createMigratedDatabase();
    try {
      const legacy = {
        format: BACKUP_FORMAT,
        version: 3,
        app: 'Epilog',
        appVersion: '1.0.0',
        exportedAt: '2024-01-01T00:00:00.000Z',
        items: [
          {
            mediaType: 'series',
            title: 'Série com notas v3',
            status: 'WATCHING',
            seasons: [
              {
                seasonNumber: 1,
                episodes: [
                  {
                    episodeNumber: 1,
                    userRating: 4.5,
                    watched: false,
                  },
                ],
              },
            ],
          },
        ],
      };

      await importBackupFromJson(target, JSON.stringify(legacy));
      const series = await target.getFirstAsync<{ id: number }>(
        "SELECT id FROM media_items WHERE title = 'Série com notas v3'"
      );
      const [episode] = await getSeriesEpisodes(target, series!.id);
      expect(episode?.userRating).toBe(9);

      const parsed = validateBackup(legacy);
      expect(parsed.items[0]?.seasons[0]?.episodes[0]?.userRating).toBe(9);

      // Backups v4 já usam a escala unificada e não são convertidos.
      const v4 = validateBackup({ ...legacy, version: 4 });
      expect(v4.items[0]?.seasons[0]?.episodes[0]?.userRating).toBe(4.5);
    } finally {
      target.close();
    }
  });

  it('preserva avaliação e anotações locais do título ao mesclar', async () => {
    const source = await createMigratedDatabase();
    const target = await createMigratedDatabase();
    try {
      const { movieId } = await seedLibrary(source);
      await updateMediaReview(source, movieId, {
        userRating: 7,
        notes: 'Nota do backup',
      });
      const backup = await exportBackup(source, '1.2.0');

      const existingId = await createMediaItem(target, {
        tmdbId: 603,
        mediaType: 'movie',
        title: 'Matrix',
        releaseYear: 1999,
        status: 'COMPLETED',
      });
      await updateMediaReview(target, existingId, {
        userRating: 3,
        notes: 'Nota local',
      });

      await importBackup(target, backup);

      const after = await getMediaItem(target, existingId);
      expect(after?.userRating).toBe(3);
      expect(after?.notes).toBe('Nota local');

      // Campos vazios no aparelho são preenchidos pelo backup.
      await updateMediaReview(target, existingId, { userRating: null, notes: null });
      await importBackup(target, backup);
      const filled = await getMediaItem(target, existingId);
      expect(filled?.userRating).toBe(7);
      expect(filled?.notes).toBe('Nota do backup');
    } finally {
      source.close();
      target.close();
    }
  });

  it('importa backup v1 legado tratando os campos novos como nulos', async () => {
    const target = await createMigratedDatabase();
    try {
      const legacy = {
        format: BACKUP_FORMAT,
        version: 1,
        app: 'Epilog',
        appVersion: '0.9.0',
        exportedAt: '2024-01-01T00:00:00.000Z',
        items: [
          {
            mediaType: 'series',
            title: 'Série legada v1',
            status: 'WATCHING',
            seasons: [
              {
                seasonNumber: 1,
                episodes: [
                  {
                    episodeNumber: 1,
                    name: 'Episódio antigo',
                    watched: true,
                    watchedAt: '2024-01-02T00:00:00.000Z',
                  },
                ],
              },
            ],
          },
        ],
      };

      const summary = await importBackupFromJson(target, JSON.stringify(legacy));
      expect(summary.importedItems).toBe(1);

      const series = await target.getFirstAsync<{ id: number }>(
        "SELECT id FROM media_items WHERE title = 'Série legada v1'"
      );
      const [episode] = await getSeriesEpisodes(target, series!.id);
      expect(episode?.watched).toBe(true);
      expect(episode?.watchedAt).toBe('2024-01-02T00:00:00.000Z');
      expect(episode?.userRating).toBeNull();
      expect(episode?.notes).toBeNull();

      const history = await getEpisodeWatchHistory(target, episode!.id);
      expect(history).toHaveLength(1);
      expect(history[0]?.watchedAt).toBe('2024-01-02T00:00:00.000Z');
    } finally {
      target.close();
    }
  });

  it('importa backup v2 concluído gerando a visualização inicial do filme', async () => {
    const target = await createMigratedDatabase();
    try {
      const legacy = {
        format: BACKUP_FORMAT,
        version: 2,
        app: 'Epilog',
        appVersion: '0.9.0',
        exportedAt: '2024-01-01T00:00:00.000Z',
        items: [
          {
            mediaType: 'movie',
            title: 'Filme legado v2',
            status: 'COMPLETED',
            completedAt: '2023-05-05T18:00:00.000Z',
            lastWatchedAt: '2023-05-05T18:00:00.000Z',
            seasons: [],
          },
        ],
      };

      const summary = await importBackupFromJson(target, JSON.stringify(legacy));
      expect(summary.importedItems).toBe(1);

      const movie = await target.getFirstAsync<{ id: number }>(
        "SELECT id FROM media_items WHERE title = 'Filme legado v2'"
      );
      const history = await getMediaWatchHistory(target, movie!.id);
      expect(history).toHaveLength(1);
      expect(history[0]?.episodeId).toBeNull();
      expect(history[0]?.watchedAt).toBe('2023-05-05T18:00:00.000Z');
    } finally {
      target.close();
    }
  });

  it('exporta múltiplos rewatches de filme e episódio no backup v4', async () => {
    const source = await createMigratedDatabase();
    try {
      const { movieId, seriesId } = await seedLibrary(source);
      const episodes = await getSeriesEpisodes(source, seriesId);

      await addWatchEntry(source, {
        mediaItemId: movieId,
        watchedAt: '2024-06-01T12:00:00.000Z',
      });
      await addWatchEntry(source, {
        mediaItemId: seriesId,
        episodeId: episodes[0]!.id,
        watchedAt: '2024-07-01T20:00:00.000Z',
      });

      const backup = await exportBackup(source, '1.0.0');
      expect(backup.version).toBe(6);

      const movie = backup.items.find((item) => item.mediaType === 'movie');
      expect(movie?.watchHistory?.map((entry) => entry.watchedAt)).toEqual([
        '2024-04-01T12:00:00.000Z',
        '2024-06-01T12:00:00.000Z',
      ]);

      const series = backup.items.find((item) => item.mediaType === 'series');
      const episode = series?.seasons[0]?.episodes[0];
      expect(episode?.watchHistory?.map((entry) => entry.watchedAt)).toEqual([
        '2024-02-02T20:00:00.000Z',
        '2024-07-01T20:00:00.000Z',
      ]);
    } finally {
      source.close();
    }
  });

  it('restaura o histórico v3 e é idempotente sem duplicar rewatches', async () => {
    const source = await createMigratedDatabase();
    const target = await createMigratedDatabase();
    try {
      const { movieId, seriesId } = await seedLibrary(source);
      const sourceEpisodes = await getSeriesEpisodes(source, seriesId);

      await addWatchEntry(source, {
        mediaItemId: movieId,
        watchedAt: '2024-06-01T12:00:00.000Z',
      });
      await addWatchEntry(source, {
        mediaItemId: seriesId,
        episodeId: sourceEpisodes[0]!.id,
        watchedAt: '2024-07-01T20:00:00.000Z',
      });

      const backup = await exportBackup(source, '1.0.0');

      await importBackup(target, backup);

      const targetMovie = await target.getFirstAsync<{ id: number }>(
        "SELECT id FROM media_items WHERE title = 'Matrix'"
      );
      const targetSeries = await target.getFirstAsync<{ id: number }>(
        "SELECT id FROM media_items WHERE title = 'Breaking Bad'"
      );
      const targetEpisodes = await getSeriesEpisodes(target, targetSeries!.id);

      expect(
        (await getMediaWatchHistory(target, targetMovie!.id)).map(
          (entry) => entry.watchedAt
        )
      ).toEqual([
        '2024-06-01T12:00:00.000Z',
        '2024-04-01T12:00:00.000Z',
      ]);
      expect(
        (await getEpisodeWatchHistory(target, targetEpisodes[0]!.id)).map(
          (entry) => entry.watchedAt
        )
      ).toEqual([
        '2024-07-01T20:00:00.000Z',
        '2024-02-02T20:00:00.000Z',
      ]);

      await importBackup(target, backup);

      expect(await getMediaWatchHistory(target, targetMovie!.id)).toHaveLength(2);
      expect(
        await getEpisodeWatchHistory(target, targetEpisodes[0]!.id)
      ).toHaveLength(2);
    } finally {
      source.close();
      target.close();
    }
  });

  it('normaliza watchHistory ausente e rejeita entradas inválidas', () => {
    const normalized = validateBackup({
      format: BACKUP_FORMAT,
      version: 2,
      items: [
        {
          mediaType: 'series',
          title: 'Série v2',
          status: 'WATCHING',
          seasons: [
            {
              seasonNumber: 1,
              episodes: [{ episodeNumber: 1, watched: true, watchedAt: '2024-01-01T00:00:00.000Z' }],
            },
          ],
        },
      ],
    });

    expect(normalized.items[0]?.watchHistory).toEqual([]);
    expect(normalized.items[0]?.seasons[0]?.episodes[0]?.watchHistory).toEqual([]);

    expect(() =>
      validateBackup({
        format: BACKUP_FORMAT,
        version: 3,
        items: [
          {
            mediaType: 'movie',
            title: 'Filme inválido',
            status: 'COMPLETED',
            seasons: [],
            watchHistory: [{ watchedAt: '' }],
          },
        ],
      })
    ).toThrow(/não pode estar vazia/);

    expect(() =>
      validateBackup({
        format: BACKUP_FORMAT,
        version: 3,
        items: [
          {
            mediaType: 'movie',
            title: 'Filme inválido',
            status: 'COMPLETED',
            seasons: [],
            watchHistory: 'não é lista',
          },
        ],
      })
    ).toThrow(/deve ser uma lista/);
  });

  it('mescla avaliação e anotações v2 sem perder dados locais', async () => {
    const source = await createMigratedDatabase();
    const target = await createMigratedDatabase();
    try {
      const { seriesId } = await seedLibrary(source);
      const sourceEpisodes = await getSeriesEpisodes(source, seriesId);
      await updateEpisode(source, sourceEpisodes[0]!.id, {
        userRating: 5,
        notes: 'Nota do backup',
      });
      await updateEpisode(source, sourceEpisodes[1]!.id, {
        userRating: 3.5,
        notes: 'Anotação do backup',
      });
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
            ],
          },
        ],
      });
      const targetEpisodes = await getSeriesEpisodes(target, existingId);
      // Episódio 1: anotação local deve prevalecer; avaliação vazia é preenchida.
      await updateEpisode(target, targetEpisodes[0]!.id, { notes: 'Anotação local' });
      // Episódio 2: avaliação local deve prevalecer; anotação vazia é preenchida.
      await updateEpisode(target, targetEpisodes[1]!.id, { userRating: 2 });

      await importBackup(target, backup);

      const after = await getSeriesEpisodes(target, existingId);
      const episodeOne = after.find((episode) => episode.episodeNumber === 1);
      const episodeTwo = after.find((episode) => episode.episodeNumber === 2);

      expect(episodeOne?.userRating).toBe(5);
      expect(episodeOne?.notes).toBe('Anotação local');
      expect(episodeOne?.watched).toBe(true);

      expect(episodeTwo?.userRating).toBe(2);
      expect(episodeTwo?.notes).toBe('Anotação do backup');
      expect(episodeTwo?.watched).toBe(false);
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
      validateBackup({ format: BACKUP_FORMAT, version: 0, items: [] })
    ).toThrow(/Versão/);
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
