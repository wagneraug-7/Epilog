import {
  createMediaItem,
  updateMediaReview,
} from '@/database/repositories/mediaRepository';
import {
  getSeasonEpisodes,
  getSeasonsWithProgress,
  setEpisodeWatched,
  updateEpisode,
} from '@/database/repositories/seriesRepository';
import { listEpisodeRanking } from '@/database/repositories/rankingRepository';
import { createMigratedDatabase } from './support/nodeDatabase';
import type { NodeTestDatabase } from './support/nodeDatabase';

async function seriesEpisodeIds(
  db: NodeTestDatabase,
  mediaItemId: number,
  seasonNumber: number
): Promise<number[]> {
  const seasons = await getSeasonsWithProgress(db, mediaItemId);
  const season = seasons.find((entry) => entry.seasonNumber === seasonNumber);
  if (!season) throw new Error(`Temporada ${seasonNumber} não encontrada`);
  const episodes = await getSeasonEpisodes(db, season.id);
  return episodes.map((episode) => episode.id);
}

describe('ranking de episódios', () => {
  let db: NodeTestDatabase;

  beforeEach(async () => {
    db = await createMigratedDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('ordena por nota do episódio, nota da série, primeira visualização e identificação', async () => {
    const alfaId = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Alfa',
      status: 'WATCHING',
      seasons: [
        {
          seasonNumber: 1,
          episodes: [
            { episodeNumber: 1, name: 'A1' },
            { episodeNumber: 2, name: 'A2' },
          ],
        },
        {
          seasonNumber: 2,
          episodes: [{ episodeNumber: 1, name: 'A3' }],
        },
      ],
    });
    await updateMediaReview(db, alfaId, { userRating: 9.0 });

    const betaId = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Beta',
      status: 'WATCHING',
      seasons: [
        { seasonNumber: 1, episodes: [{ episodeNumber: 1, name: 'B1' }] },
      ],
    });

    const gamaId = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Gama',
      status: 'WATCHING',
      seasons: [
        {
          seasonNumber: 1,
          episodes: [
            { episodeNumber: 1, name: 'C1' },
            { episodeNumber: 2, name: 'C2' },
          ],
        },
      ],
    });
    await updateMediaReview(db, gamaId, { userRating: 8.0 });

    const [a1, a2] = await seriesEpisodeIds(db, alfaId, 1);
    const [a3] = await seriesEpisodeIds(db, alfaId, 2);
    const [b1] = await seriesEpisodeIds(db, betaId, 1);
    const [c1, c2] = await seriesEpisodeIds(db, gamaId, 1);

    for (const id of [a1, a2, a3, b1, c1, c2]) {
      await updateEpisode(db, id!, { userRating: 9.5 });
    }
    // A3 fica com nota menor para testar o primeiro critério.
    await updateEpisode(db, a3!, { userRating: 9.0 });

    // Reassistido: a primeira data registrada é a que conta.
    await setEpisodeWatched(db, a1!, true, '2024-02-10T20:00:00.000Z');
    await setEpisodeWatched(db, a1!, true, '2024-01-10T20:00:00.000Z');
    await setEpisodeWatched(db, a2!, true, '2024-01-05T20:00:00.000Z');
    await setEpisodeWatched(db, b1!, true, '2024-01-01T20:00:00.000Z');
    await setEpisodeWatched(db, c1!, true, '2024-01-01T20:00:00.000Z');
    // C2 fica sem primeira visualização (nunca assistido).

    const ranking = await listEpisodeRanking(db);

    expect(
      ranking.map((entry) => ({
        rank: entry.rank,
        series: entry.seriesTitle,
        season: entry.seasonNumber,
        episode: entry.episodeNumber,
        rating: entry.rating,
      }))
    ).toEqual([
      { rank: 1, series: 'Alfa', season: 1, episode: 2, rating: 9.5 },
      { rank: 2, series: 'Alfa', season: 1, episode: 1, rating: 9.5 },
      { rank: 3, series: 'Gama', season: 1, episode: 1, rating: 9.5 },
      { rank: 4, series: 'Gama', season: 1, episode: 2, rating: 9.5 },
      { rank: 5, series: 'Beta', season: 1, episode: 1, rating: 9.5 },
      { rank: 6, series: 'Alfa', season: 2, episode: 1, rating: 9.0 },
    ]);
  });

  it('ignora episódios sem nota e séries de outros tipos', async () => {
    const seriesId = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Série',
      status: 'WATCHING',
      seasons: [
        {
          seasonNumber: 1,
          episodes: [
            { episodeNumber: 1, name: 'Com nota' },
            { episodeNumber: 2, name: 'Sem nota' },
          ],
        },
      ],
    });
    const [rated, unrated] = await seriesEpisodeIds(db, seriesId, 1);
    await updateEpisode(db, rated!, { userRating: 7.5 });
    expect(await listEpisodeRanking(db)).toHaveLength(1);

    await updateEpisode(db, unrated!, { userRating: 6.0 });
    expect((await listEpisodeRanking(db)).map((entry) => entry.episodeNumber)).toEqual([
      1, 2,
    ]);
  });
});
