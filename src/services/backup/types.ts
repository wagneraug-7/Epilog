import type { LibraryStatus, MediaType } from '@/types/models';

export const BACKUP_FORMAT = 'epilog-backup';
export const BACKUP_VERSION = 6;
export const BACKUP_APP = 'Epilog';
export const MAX_BACKUP_ITEMS = 20_000;
export const MAX_BACKUP_EPISODES = 100_000;

/** Uma visualização dentro do histórico de um filme ou episódio. */
export interface BackupWatchEntry {
  watchedAt: string;
  createdAt?: string | null;
}

export interface BackupEpisode {
  episodeNumber: number;
  tmdbId: number | null;
  name: string | null;
  overview: string | null;
  airDate: string | null;
  runtime: number | null;
  stillPath: string | null;
  userRating: number | null;
  notes: string | null;
  /** Nota IMDb do episódio (v6+), de 0.1 a 10.0. */
  imdbRating: number | null;
  watched: boolean;
  watchedAt: string | null;
  watchHistory?: BackupWatchEntry[];
}

export interface BackupSeason {
  seasonNumber: number;
  tmdbId: number | null;
  name: string | null;
  overview: string | null;
  airDate: string | null;
  posterPath: string | null;
  episodes: BackupEpisode[];
}

export interface BackupMedia {
  tmdbId: number | null;
  mediaType: MediaType;
  title: string;
  originalTitle: string | null;
  overview: string | null;
  posterPath: string | null;
  releaseYear: number | null;
  genres: string[];
  runtime: number | null;
  status: LibraryStatus;
  productionStatus: string | null;
  totalSeasons: number | null;
  isManual: boolean;
  dateAdded: string;
  completedAt: string | null;
  lastActivityAt: string;
  lastWatchedAt: string | null;
  metadataUpdatedAt: string | null;
  /** Avaliação pessoal do título, de 0.1 a 10.0 (v4+). */
  userRating: number | null;
  /** Resenha ou anotações pessoais do título (v4+). */
  notes: string | null;
  /** Identificador IMDb do título (v5+). */
  imdbId: string | null;
  /** Nota IMDb do título, de 0.1 a 10.0 (v5+). */
  imdbRating: number | null;
  seasons: BackupSeason[];
  /** Histórico de visualizações de filmes (v3+). */
  watchHistory?: BackupWatchEntry[];
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  app: typeof BACKUP_APP;
  appVersion: string;
  exportedAt: string;
  items: BackupMedia[];
}

export interface ImportSummary {
  importedItems: number;
  mergedItems: number;
  restoredEpisodes: number;
  restoredSeasons: number;
  warnings: string[];
}

export class BackupValidationError extends Error {
  constructor(
    message: string,
    public readonly path: string = 'backup'
  ) {
    super(message);
    this.name = 'BackupValidationError';
  }
}
