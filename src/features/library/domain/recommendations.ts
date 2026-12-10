import type { MediaItemWithProgress } from '@/types/models';

/** Sugestão principal exibida no topo da Home. */
export interface HeroRecommendation {
  item: MediaItemWithProgress;
  reason: string;
  actionLabel: string;
  kind: 'final-stretch' | 'genre-match' | 'continue-watching' | 'planned';
}

/** Prateleira horizontal gerada a partir da biblioteca local. */
export interface SmartShelf {
  key: string;
  title: string;
  subtitle: string;
  items: MediaItemWithProgress[];
}

const HERO_FINAL_STRETCH_MIN = 0.75;
const SHELF_FINAL_STRETCH_MIN = 0.7;
const FAVORITE_RATING = 7.5;
const REWATCH_RATING = 8.5;

function seriesProgress(item: MediaItemWithProgress): number {
  if (item.mediaType !== 'series' || item.episodeCount <= 0) return 0;
  return item.watchedEpisodeCount / item.episodeCount;
}

function isFinalStretch(item: MediaItemWithProgress, minimum: number): boolean {
  if (item.mediaType !== 'series' || item.episodeCount <= 0) return false;
  if (item.status !== 'WATCHING' && item.status !== 'PAUSED') return false;
  const progress = seriesProgress(item);
  return progress >= minimum && progress < 1;
}

function byRecentActivity(a: MediaItemWithProgress, b: MediaItemWithProgress): number {
  const diff = b.lastActivityAt.localeCompare(a.lastActivityAt);
  return diff !== 0 ? diff : a.id - b.id;
}

function byRecentAddition(a: MediaItemWithProgress, b: MediaItemWithProgress): number {
  const diff = b.dateAdded.localeCompare(a.dateAdded);
  return diff !== 0 ? diff : a.id - b.id;
}

function normalizedGenre(genre: string): string {
  return genre.trim().toLocaleLowerCase('pt-BR');
}

function hasGenre(item: MediaItemWithProgress, genre: string): boolean {
  const target = normalizedGenre(genre);
  return item.genres.some((value) => normalizedGenre(value) === target);
}

interface GenreWeight {
  genre: string;
  count: number;
}

/**
 * Gêneros predominantes entre um conjunto de títulos, ordenados por
 * frequência e, em caso de empate, alfabeticamente.
 */
function collectFavoriteGenres(
  items: readonly MediaItemWithProgress[],
  predicate: (item: MediaItemWithProgress) => boolean
): GenreWeight[] {
  const weights = new Map<string, GenreWeight>();

  for (const item of items) {
    if (!predicate(item)) continue;
    for (const rawGenre of item.genres) {
      const genre = rawGenre.trim();
      if (!genre) continue;
      const key = normalizedGenre(genre);
      const current = weights.get(key);
      if (current) {
        current.count += 1;
      } else {
        weights.set(key, { genre, count: 1 });
      }
    }
  }

  return [...weights.values()].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.genre.localeCompare(b.genre, 'pt-BR', { sensitivity: 'base' });
  });
}

/**
 * Escolhe a sugestão principal da Home de forma determinística:
 * reta final → afinidade de gênero → retomada → fila de planejados.
 */
export function pickHeroRecommendation(
  items: readonly MediaItemWithProgress[]
): HeroRecommendation | null {
  const finalStretch = items
    .filter(
      (item) =>
        item.mediaType === 'series' &&
        item.status === 'WATCHING' &&
        isFinalStretch(item, HERO_FINAL_STRETCH_MIN)
    )
    .sort(byRecentActivity)[0];

  if (finalStretch) {
    return {
      item: finalStretch,
      reason: 'Faltam poucos episódios para concluir',
      actionLabel: 'Continuar',
      kind: 'final-stretch',
    };
  }

  const favoriteGenres = collectFavoriteGenres(
    items,
    (item) => (item.userRating ?? 0) >= FAVORITE_RATING
  );

  for (const favorite of favoriteGenres) {
    const match = items
      .filter((item) => item.status === 'PLANNED' && hasGenre(item, favorite.genre))
      .sort(byRecentAddition)[0];

    if (match) {
      return {
        item: match,
        reason: `Combina com seus favoritos de ${favorite.genre}`,
        actionLabel: 'Ver detalhes',
        kind: 'genre-match',
      };
    }
  }

  const continueWatching = items
    .filter(
      (item) =>
        item.mediaType === 'series' &&
        item.status === 'WATCHING' &&
        item.episodeCount > 0 &&
        item.watchedEpisodeCount < item.episodeCount
    )
    .sort(byRecentActivity)[0];

  if (continueWatching) {
    return {
      item: continueWatching,
      reason: 'Continue de onde parou',
      actionLabel: 'Continuar',
      kind: 'continue-watching',
    };
  }

  const planned = items.filter((item) => item.status === 'PLANNED').sort(byRecentAddition)[0];

  if (planned) {
    return {
      item: planned,
      reason: 'Na sua lista Quero assistir',
      actionLabel: 'Ver detalhes',
      kind: 'planned',
    };
  }

  return null;
}

/**
 * Monta as prateleiras inteligentes da Home. Prateleiras sem itens nunca são
 * retornadas, então a tela pode renderizar a lista diretamente.
 */
export function buildSmartShelves(
  items: readonly MediaItemWithProgress[]
): SmartShelf[] {
  const shelves: SmartShelf[] = [];

  const finalStretch = items
    .filter((item) => isFinalStretch(item, SHELF_FINAL_STRETCH_MIN))
    .sort((a, b) => {
      const progressDiff = seriesProgress(b) - seriesProgress(a);
      return progressDiff !== 0 ? progressDiff : byRecentActivity(a, b);
    });

  if (finalStretch.length > 0) {
    shelves.push({
      key: 'final-stretch',
      title: 'Na reta final',
      subtitle: 'Faltam poucos episódios para concluir',
      items: finalStretch,
    });
  }

  const favoriteGenres = collectFavoriteGenres(
    items,
    (item) => item.status === 'COMPLETED' || (item.userRating ?? 0) >= FAVORITE_RATING
  );

  for (const favorite of favoriteGenres) {
    const matches = items
      .filter(
        (item) =>
          (item.status === 'PLANNED' || item.status === 'PAUSED') &&
          hasGenre(item, favorite.genre)
      )
      .sort(byRecentAddition);

    if (matches.length > 0) {
      shelves.push({
        key: `genre-${normalizedGenre(favorite.genre)}`,
        title: `Porque você curtiu ${favorite.genre}`,
        subtitle: 'Baseado no que você mais gostou',
        items: matches,
      });
      break;
    }
  }

  const queue = items.filter((item) => item.status === 'PLANNED').sort(byRecentAddition);

  if (queue.length > 0) {
    shelves.push({
      key: 'planned',
      title: 'Quero assistir',
      subtitle: 'Na sua fila de planejados',
      items: queue,
    });
  }

  const rewatch = items
    .filter(
      (item) => item.status === 'COMPLETED' && (item.userRating ?? 0) >= REWATCH_RATING
    )
    .sort((a, b) => {
      const dateA = a.lastWatchedAt ?? a.completedAt ?? a.lastActivityAt;
      const dateB = b.lastWatchedAt ?? b.completedAt ?? b.lastActivityAt;
      const diff = dateA.localeCompare(dateB);
      return diff !== 0 ? diff : a.id - b.id;
    });

  if (rewatch.length > 0) {
    shelves.push({
      key: 'rewatch',
      title: 'Para reassistir',
      subtitle: 'Favoritos que valem outra sessão',
      items: rewatch,
    });
  }

  return shelves;
}
