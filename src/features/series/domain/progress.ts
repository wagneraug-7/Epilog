import { isEpisodeAired } from '@/utils/date';

export interface ProgressEpisodeInput {
  seasonNumber: number;
  episodeNumber: number;
  watched: boolean;
  airDate?: string | null;
  name?: string | null;
}

export interface SeasonProgress {
  seasonNumber: number;
  totalEpisodes: number;
  watchedEpisodes: number;
  remainingEpisodes: number;
  percent: number;
}

export interface NextEpisode {
  seasonNumber: number;
  episodeNumber: number;
  name: string | null;
  airDate: string | null;
  /** Indica que o episódio ainda não foi exibido. */
  isFuture: boolean;
}

export interface SeriesProgress {
  totalEpisodes: number;
  watchedEpisodes: number;
  remainingEpisodes: number;
  percent: number;
  seasons: SeasonProgress[];
  nextEpisode: NextEpisode | null;
  /** Todos os episódios conhecidos foram assistidos. Não significa "concluída". */
  isCaughtUp: boolean;
}

function percentOf(watched: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, (watched / total) * 100));
}

function compareEpisodes(a: ProgressEpisodeInput, b: ProgressEpisodeInput): number {
  if (a.seasonNumber !== b.seasonNumber) return a.seasonNumber - b.seasonNumber;
  return a.episodeNumber - b.episodeNumber;
}

export function getSeasonProgress(
  episodes: ProgressEpisodeInput[],
  seasonNumber: number
): SeasonProgress {
  const seasonEpisodes = episodes.filter((episode) => episode.seasonNumber === seasonNumber);
  const watched = seasonEpisodes.filter((episode) => episode.watched).length;
  return {
    seasonNumber,
    totalEpisodes: seasonEpisodes.length,
    watchedEpisodes: watched,
    remainingEpisodes: Math.max(0, seasonEpisodes.length - watched),
    percent: percentOf(watched, seasonEpisodes.length),
  };
}

/**
 * Calcula o progresso de uma série a partir dos episódios conhecidos.
 *
 * Regra importante: estar "em dia" (todos os episódios exibidos assistidos)
 * não conclui a série automaticamente. O status pessoal é sempre do usuário.
 */
export function computeSeriesProgress(
  episodes: ProgressEpisodeInput[],
  options: { today?: string } = {}
): SeriesProgress {
  const sorted = [...episodes].sort(compareEpisodes);
  const totalEpisodes = sorted.length;
  const watchedEpisodes = sorted.filter((episode) => episode.watched).length;
  const remainingEpisodes = Math.max(0, totalEpisodes - watchedEpisodes);

  const seasonNumbers = Array.from(
    new Set(sorted.filter((episode) => episode.seasonNumber > 0).map((e) => e.seasonNumber))
  ).sort((a, b) => a - b);

  const seasons = seasonNumbers.map((seasonNumber) =>
    getSeasonProgress(sorted, seasonNumber)
  );

  const unwatched = sorted.filter((episode) => !episode.watched);
  const nextAired = unwatched.find(
    (episode) => episode.airDate == null || isEpisodeAired(episode, options.today)
  );
  const nextFuture = unwatched.find(
    (episode) => episode.airDate != null && !isEpisodeAired(episode, options.today)
  );
  const next = nextAired ?? nextFuture ?? null;

  return {
    totalEpisodes,
    watchedEpisodes,
    remainingEpisodes,
    percent: percentOf(watchedEpisodes, totalEpisodes),
    seasons,
    nextEpisode: next
      ? {
          seasonNumber: next.seasonNumber,
          episodeNumber: next.episodeNumber,
          name: next.name ?? null,
          airDate: next.airDate ?? null,
          isFuture: next === nextFuture,
        }
      : null,
    isCaughtUp: totalEpisodes > 0 && watchedEpisodes === totalEpisodes,
  };
}

const FINISHED_PRODUCTION_STATUSES = new Set(['ended', 'canceled', 'cancelled']);

export function isProductionFinished(productionStatus: string | null | undefined): boolean {
  if (!productionStatus) return false;
  return FINISHED_PRODUCTION_STATUSES.has(productionStatus.trim().toLowerCase());
}

/**
 * Sugestão (nunca automática) de conclusão: produção encerrada e progresso 100%.
 */
export function suggestSeriesCompletion(
  productionStatus: string | null | undefined,
  progress: Pick<SeriesProgress, 'isCaughtUp'>
): boolean {
  return isProductionFinished(productionStatus) && progress.isCaughtUp;
}

export function isSeriesUpToDate(
  status: string,
  progress: Pick<SeriesProgress, 'isCaughtUp'>
): boolean {
  return status === 'WATCHING' && progress.isCaughtUp;
}
