import { createMediaItem, updateMediaReview } from '@/database/repositories/mediaRepository';
import { getSeasonEpisodes, getSeasonsWithProgress, updateEpisode } from '@/database/repositories/seriesRepository';
import {
  getCommentedEpisodeCounts,
  getCommentedEpisodes,
} from '@/database/repositories/reviewsRepository';
import { createMigratedDatabase } from './support/nodeDatabase';
import type { NodeTestDatabase } from './support/nodeDatabase';

describe('resenhas e anotações', () => {
  let db: NodeTestDatabase;

  beforeEach(async () => {
    db = await createMigratedDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('conta apenas episódios com anotação escrita e ignora espaços', async () => {
    const withNotes = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Com anotações',
      status: 'WATCHING',
      seasons: [
        {
          seasonNumber: 1,
          episodes: [
            { episodeNumber: 1, name: 'Comentado' },
            { episodeNumber: 2, name: 'Em branco' },
          ],
        },
        {
          seasonNumber: 2,
          episodes: [{ episodeNumber: 1, name: 'Outro comentado' }],
        },
      ],
    });

    const withoutNotes = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Sem anotações',
      status: 'WATCHING',
      seasons: [
        { seasonNumber: 1, episodes: [{ episodeNumber: 1, name: 'Nada' }] },
      ],
    });

    const firstSeason = await getSeasonsWithProgress(db, withNotes);
    const seasonOneEpisodes = await getSeasonEpisodes(db, firstSeason[0]!.id);
    const seasonTwoEpisodes = await getSeasonEpisodes(db, firstSeason[1]!.id);

    await updateEpisode(db, seasonOneEpisodes[0]!.id, { notes: '  Ótimo episódio.  ' });
    await updateEpisode(db, seasonOneEpisodes[1]!.id, { notes: '   ' });
    await updateEpisode(db, seasonTwoEpisodes[0]!.id, { notes: 'Reviravolta.' });

    const counts = await getCommentedEpisodeCounts(db);
    expect(counts.get(withNotes)).toBe(2);
    expect(counts.get(withoutNotes)).toBeUndefined();

    const commented = await getCommentedEpisodes(db, withNotes);
    expect(
      commented.map((entry) => ({
        season: entry.seasonNumber,
        episode: entry.episode.episodeNumber,
      }))
    ).toEqual([
      { season: 1, episode: 1 },
      { season: 2, episode: 1 },
    ]);
    expect(await getCommentedEpisodes(db, withoutNotes)).toEqual([]);
  });

  it('mantém resenha geral e anotações de filmes independentes', async () => {
    const withNotes = await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Filme comentado',
      status: 'COMPLETED',
    });
    await updateMediaReview(db, withNotes, { userRating: 7.5, notes: 'Gostei muito.' });

    const emptyNotes = await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Filme sem texto',
      status: 'WATCHING',
    });
    await updateMediaReview(db, emptyNotes, { notes: '   ' });

    const countsAfterMovies = await getCommentedEpisodeCounts(db);
    expect(countsAfterMovies.size).toBe(0);
  });

  it('impede avaliar títulos ainda não assistidos', async () => {
    const planned = await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Filme planejado',
      status: 'PLANNED',
    });

    await expect(
      updateMediaReview(db, planned, { userRating: 9, notes: 'Cedo demais.' })
    ).rejects.toThrow(/assistido/);
  });
});
