import { createMediaItem, getMediaItem, listMediaWithProgress } from '@/database/repositories/mediaRepository';
import { getSeasonsWithProgress } from '@/database/repositories/seriesRepository';
import { createMigratedDatabase } from './support/nodeDatabase';

describe('estrutura do banco', () => {
  it('cria um filme e lê de volta', async () => {
    const db = await createMigratedDatabase();
    try {
      const id = await createMediaItem(db, {
        mediaType: 'movie',
        title: 'Cidade de Deus',
        releaseYear: 2002,
        status: 'COMPLETED',
      });

      const movie = await getMediaItem(db, id);
      expect(movie).not.toBeNull();
      expect(movie?.title).toBe('Cidade de Deus');
      expect(movie?.status).toBe('COMPLETED');
      expect(movie?.completedAt).toBeTruthy();
      expect(movie?.lastWatchedAt).toBeTruthy();
    } finally {
      db.close();
    }
  });

  it('cria uma série com temporadas e episódios', async () => {
    const db = await createMigratedDatabase();
    try {
      const id = await createMediaItem(db, {
        mediaType: 'series',
        title: 'Breaking Bad',
        releaseYear: 2008,
        status: 'WATCHING',
        seasons: [
          {
            seasonNumber: 1,
            name: 'Temporada 1',
            episodes: [
              { episodeNumber: 1, name: 'Pilot' },
              { episodeNumber: 2, name: 'Cat in the Bag' },
            ],
          },
        ],
      });

      const seasons = await getSeasonsWithProgress(db, id);
      expect(seasons).toHaveLength(1);
      expect(seasons[0]?.episodeCount).toBe(2);
      expect(seasons[0]?.watchedEpisodeCount).toBe(0);

      const items = await listMediaWithProgress(db);
      expect(items[0]?.episodeCount).toBe(2);
    } finally {
      db.close();
    }
  });
});
