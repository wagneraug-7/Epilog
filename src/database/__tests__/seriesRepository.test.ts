import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  createMediaItem,
  deleteMediaItem,
  DuplicateMediaError,
  getMediaItem,
  getNextEpisodes,
  updateMediaStatus,
} from '@/database/repositories/mediaRepository';
import {
  DuplicateEpisodeError,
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
import { createMigratedDatabase } from './support/nodeDatabase';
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
