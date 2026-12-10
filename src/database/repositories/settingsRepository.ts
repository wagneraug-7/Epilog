import type { SqlExecutor } from '../executor';
import { LIBRARY_SORT_OPTIONS } from '@/features/library/domain/sorting';
import type { LibrarySortOption } from '@/features/library/domain/sorting';
import { nowIso } from '@/utils/date';

export const SETTINGS_KEYS = {
  themeMode: 'theme_mode',
  tmdbApiKey: 'tmdb_api_key',
  librarySort: 'library_sort',
} as const;

export const DEFAULT_LIBRARY_SORT: LibrarySortOption = 'recent_activity';

const LIBRARY_SORT_VALUES = new Set<string>(
  LIBRARY_SORT_OPTIONS.map((option) => option.value)
);

function isLibrarySortOption(value: string | null): value is LibrarySortOption {
  return value !== null && LIBRARY_SORT_VALUES.has(value);
}

export type SettingsKey = (typeof SETTINGS_KEYS)[keyof typeof SETTINGS_KEYS];

export async function getSetting(db: SqlExecutor, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM app_settings WHERE key = ?',
    [key]
  );
  return row?.value ?? null;
}

export async function setSetting(
  db: SqlExecutor,
  key: string,
  value: string
): Promise<void> {
  await db.runAsync(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [key, value, nowIso()]
  );
}

export async function deleteSetting(db: SqlExecutor, key: string): Promise<void> {
  await db.runAsync('DELETE FROM app_settings WHERE key = ?', [key]);
}

export async function getAllSettings(db: SqlExecutor): Promise<Record<string, string>> {
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM app_settings'
  );
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

/**
 * Ordenação salva da Biblioteca. Valores ausentes ou desconhecidos caem no
 * padrão `recent_activity`, sem lançar erro.
 */
export async function getLibrarySort(db: SqlExecutor): Promise<LibrarySortOption> {
  const stored = await getSetting(db, SETTINGS_KEYS.librarySort);
  return isLibrarySortOption(stored) ? stored : DEFAULT_LIBRARY_SORT;
}

export async function setLibrarySort(
  db: SqlExecutor,
  sort: LibrarySortOption
): Promise<void> {
  await setSetting(db, SETTINGS_KEYS.librarySort, sort);
}
