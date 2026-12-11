import {
  BACKUP_APP,
  BACKUP_FORMAT,
  BACKUP_VERSION,
  BackupValidationError,
  MAX_BACKUP_EPISODES,
  MAX_BACKUP_ITEMS,
} from './types';
import type {
  BackupEpisode,
  BackupFile,
  BackupMedia,
  BackupSeason,
  BackupWatchEntry,
} from './types';
import type { LibraryStatus, MediaType } from '@/types/models';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(path: string, message: string): never {
  throw new BackupValidationError(message, path);
}

function readString(
  object: Record<string, unknown>,
  key: string,
  path: string,
  options: { required?: boolean; fallback?: string } = {}
): string {
  const value = object[key];
  if (value === undefined || value === null) {
    if (options.required) fail(`${path}.${key}`, 'Campo de texto obrigatório ausente.');
    return options.fallback ?? '';
  }
  if (typeof value !== 'string') fail(`${path}.${key}`, 'Campo deve ser texto.');
  return value;
}

function readNullableString(
  object: Record<string, unknown>,
  key: string,
  path: string
): string | null {
  const value = object[key];
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') fail(`${path}.${key}`, 'Campo deve ser texto ou nulo.');
  return value;
}

function readNullableNumber(
  object: Record<string, unknown>,
  key: string,
  path: string
): number | null {
  const value = object[key];
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(`${path}.${key}`, 'Campo deve ser numérico ou nulo.');
  }
  return value;
}

function readInt(
  object: Record<string, unknown>,
  key: string,
  path: string,
  options: { required?: boolean; min?: number } = {}
): number | null {
  const value = readNullableNumber(object, key, path);
  if (value === null) {
    if (options.required) fail(`${path}.${key}`, 'Campo numérico obrigatório ausente.');
    return null;
  }
  if (!Number.isInteger(value)) fail(`${path}.${key}`, 'Campo deve ser um número inteiro.');
  if (options.min !== undefined && value < options.min) {
    fail(`${path}.${key}`, `Campo deve ser maior ou igual a ${options.min}.`);
  }
  return value;
}

/**
 * Backups anteriores à v4 guardavam notas de episódios na escala 0,5–5,0.
 * A partir da v4 a escala unificada é 0,1–10,0.
 */
function normalizeLegacyEpisodeRating(
  rating: number | null,
  version: number
): number | null {
  if (rating === null || version >= 4 || rating > 5) return rating;
  return Math.round(rating * 20) / 10;
}

function readBoolean(
  object: Record<string, unknown>,
  key: string,
  path: string
): boolean {
  const value = object[key];
  if (typeof value !== 'boolean') fail(`${path}.${key}`, 'Campo deve ser booleano.');
  return value;
}

function readMediaType(value: unknown, path: string): MediaType {
  if (value === 'movie' || value === 'series') return value;
  fail(path, 'Tipo de mídia inválido (esperado "movie" ou "series").');
}

function readStatus(value: unknown, path: string): LibraryStatus {
  if (
    value === 'PLANNED' ||
    value === 'WATCHING' ||
    value === 'COMPLETED' ||
    value === 'PAUSED' ||
    value === 'DROPPED'
  ) {
    return value;
  }
  fail(path, 'Status inválido.');
}

function readGenres(value: unknown, path: string): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) fail(path, 'Gêneros deve ser uma lista.');
  return value.map((genre, index) => {
    if (typeof genre !== 'string') fail(`${path}[${index}]`, 'Gênero deve ser texto.');
    return genre;
  });
}

function validateWatchHistory(
  value: unknown,
  path: string
): BackupWatchEntry[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    fail(path, 'Histórico de visualizações deve ser uma lista.');
  }
  return value.map((entry, index) => {
    const entryPath = `${path}[${index}]`;
    if (!isRecord(entry)) fail(entryPath, 'Visualização inválida.');
    const watchedAt = readString(entry, 'watchedAt', entryPath, {
      required: true,
    }).trim();
    if (!watchedAt) {
      fail(`${entryPath}.watchedAt`, 'A data da visualização não pode estar vazia.');
    }
    return {
      watchedAt,
      createdAt: readNullableString(entry, 'createdAt', entryPath),
    };
  });
}

function validateEpisode(
  value: unknown,
  path: string,
  version: number
): BackupEpisode {
  if (!isRecord(value)) fail(path, 'Episódio inválido.');
  const episodeNumber = readInt(value, 'episodeNumber', path, { required: true, min: 1 });
  if (episodeNumber === null) fail(`${path}.episodeNumber`, 'Número do episódio ausente.');
  return {
    episodeNumber,
    tmdbId: readInt(value, 'tmdbId', path),
    name: readNullableString(value, 'name', path),
    overview: readNullableString(value, 'overview', path),
    airDate: readNullableString(value, 'airDate', path),
    runtime: readInt(value, 'runtime', path, { min: 0 }),
    stillPath: readNullableString(value, 'stillPath', path),
    userRating: normalizeLegacyEpisodeRating(
      readNullableNumber(value, 'userRating', path),
      version
    ),
    notes: readNullableString(value, 'notes', path),
    imdbRating: readNullableNumber(value, 'imdbRating', path),
    watched: readBoolean(value, 'watched', path),
    watchedAt: readNullableString(value, 'watchedAt', path),
    watchHistory: validateWatchHistory(value.watchHistory, `${path}.watchHistory`),
  };
}

function validateSeason(
  value: unknown,
  path: string,
  version: number
): BackupSeason {
  if (!isRecord(value)) fail(path, 'Temporada inválida.');
  const seasonNumber = readInt(value, 'seasonNumber', path, { required: true, min: 0 });
  if (seasonNumber === null) fail(`${path}.seasonNumber`, 'Número da temporada ausente.');
  const rawEpisodes = value.episodes;
  if (!Array.isArray(rawEpisodes)) fail(`${path}.episodes`, 'Episódios deve ser uma lista.');
  return {
    seasonNumber,
    tmdbId: readInt(value, 'tmdbId', path),
    name: readNullableString(value, 'name', path),
    overview: readNullableString(value, 'overview', path),
    airDate: readNullableString(value, 'airDate', path),
    posterPath: readNullableString(value, 'posterPath', path),
    episodes: rawEpisodes.map((episode, index) =>
      validateEpisode(episode, `${path}.episodes[${index}]`, version)
    ),
  };
}

function validateMedia(
  value: unknown,
  path: string,
  version: number
): BackupMedia {
  if (!isRecord(value)) fail(path, 'Título inválido.');
  const title = readString(value, 'title', path, { required: true }).trim();
  if (!title) fail(`${path}.title`, 'O título não pode estar vazio.');
  const mediaType = readMediaType(value.mediaType, `${path}.mediaType`);
  const rawSeasons = value.seasons;
  if (!Array.isArray(rawSeasons)) fail(`${path}.seasons`, 'Temporadas deve ser uma lista.');
  const seasons = rawSeasons.map((season, index) =>
    validateSeason(season, `${path}.seasons[${index}]`, version)
  );

  return {
    tmdbId: readInt(value, 'tmdbId', path, { min: 1 }),
    mediaType,
    title,
    originalTitle: readNullableString(value, 'originalTitle', path),
    overview: readNullableString(value, 'overview', path),
    posterPath: readNullableString(value, 'posterPath', path),
    releaseYear: readInt(value, 'releaseYear', path, { min: 1800 }),
    genres: readGenres(value.genres, `${path}.genres`),
    runtime: readInt(value, 'runtime', path, { min: 0 }),
    status: readStatus(value.status, `${path}.status`),
    productionStatus: readNullableString(value, 'productionStatus', path),
    totalSeasons: readInt(value, 'totalSeasons', path, { min: 0 }),
    isManual: typeof value.isManual === 'boolean' ? value.isManual : true,
    dateAdded: readNullableString(value, 'dateAdded', path) ?? new Date().toISOString(),
    completedAt: readNullableString(value, 'completedAt', path),
    lastActivityAt:
      readNullableString(value, 'lastActivityAt', path) ?? new Date().toISOString(),
    lastWatchedAt: readNullableString(value, 'lastWatchedAt', path),
    metadataUpdatedAt: readNullableString(value, 'metadataUpdatedAt', path),
    userRating: readNullableNumber(value, 'userRating', path),
    notes: readNullableString(value, 'notes', path),
    imdbId: readNullableString(value, 'imdbId', path),
    imdbRating: readNullableNumber(value, 'imdbRating', path),
    seasons: mediaType === 'series' ? seasons : [],
    watchHistory: validateWatchHistory(value.watchHistory, `${path}.watchHistory`),
  };
}

/**
 * Valida e normaliza um backup antes de qualquer escrita no banco.
 * Rejeita formatos desconhecidos e versões futuras.
 */
export function validateBackup(value: unknown): BackupFile {
  if (!isRecord(value)) fail('backup', 'O arquivo não contém um objeto de backup.');

  if (value.format !== BACKUP_FORMAT) {
    fail('format', 'Formato de backup não reconhecido. Use um arquivo exportado pelo Epilog.');
  }
  if (value.app !== undefined && value.app !== BACKUP_APP) {
    fail('app', 'O backup não pertence ao Epilog.');
  }
  if (typeof value.version !== 'number' || !Number.isInteger(value.version)) {
    fail('version', 'Versão do backup ausente ou inválida.');
  }
  if (value.version < 1) {
    fail('version', 'Versão do backup inválida.');
  }
  if (value.version > BACKUP_VERSION) {
    fail(
      'version',
      `Este backup usa a versão ${value.version}, mais nova que a suportada pelo aplicativo (${BACKUP_VERSION}). Atualize o Epilog.`
    );
  }

  if (!Array.isArray(value.items)) fail('items', 'A lista de títulos é obrigatória.');
  if (value.items.length > MAX_BACKUP_ITEMS) {
    fail('items', `O backup excede o limite de ${MAX_BACKUP_ITEMS} títulos.`);
  }

  const items = value.items.map((item, index) =>
    validateMedia(item, `items[${index}]`, value.version as number)
  );

  const totalEpisodes = items.reduce(
    (total, item) =>
      total + item.seasons.reduce((seasonTotal, season) => seasonTotal + season.episodes.length, 0),
    0
  );
  if (totalEpisodes > MAX_BACKUP_EPISODES) {
    fail('items', `O backup excede o limite de ${MAX_BACKUP_EPISODES} episódios.`);
  }

  return {
    format: BACKUP_FORMAT,
    version: value.version,
    app: BACKUP_APP,
    appVersion: typeof value.appVersion === 'string' ? value.appVersion : 'desconhecida',
    exportedAt:
      typeof value.exportedAt === 'string' ? value.exportedAt : new Date().toISOString(),
    items,
  };
}
