import type { SqlExecutor } from './executor';

export interface Migration {
  version: number;
  name: string;
  statements: string;
}

/**
 * Migrações versionadas. Nunca edite uma migração já publicada: adicione uma
 * nova com statements idempotentes sempre que possível.
 *
 * Regra de ouro: atualizar metadados nunca pode apagar o histórico do usuário.
 * Colunas `watched`/`watched_at` são preservadas pelos repositórios.
 */
export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'estrutura inicial',
    statements: `
      CREATE TABLE IF NOT EXISTS media_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tmdb_id INTEGER,
        media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'series')),
        title TEXT NOT NULL,
        original_title TEXT,
        overview TEXT,
        poster_path TEXT,
        release_year INTEGER,
        genres TEXT NOT NULL DEFAULT '[]',
        runtime INTEGER,
        status TEXT NOT NULL DEFAULT 'PLANNED'
          CHECK (status IN ('PLANNED', 'WATCHING', 'COMPLETED', 'PAUSED', 'DROPPED')),
        production_status TEXT,
        total_seasons INTEGER,
        is_manual INTEGER NOT NULL DEFAULT 0 CHECK (is_manual IN (0, 1)),
        date_added TEXT NOT NULL,
        completed_at TEXT,
        last_activity_at TEXT NOT NULL,
        last_watched_at TEXT,
        metadata_updated_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS ux_media_tmdb
        ON media_items(media_type, tmdb_id)
        WHERE tmdb_id IS NOT NULL;

      CREATE UNIQUE INDEX IF NOT EXISTS ux_media_manual_title
        ON media_items(media_type, lower(title), COALESCE(release_year, -1))
        WHERE tmdb_id IS NULL AND is_manual = 1;

      CREATE INDEX IF NOT EXISTS ix_media_status ON media_items(status);
      CREATE INDEX IF NOT EXISTS ix_media_type ON media_items(media_type);
      CREATE INDEX IF NOT EXISTS ix_media_last_activity ON media_items(last_activity_at);

      CREATE TABLE IF NOT EXISTS seasons (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        media_item_id INTEGER NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
        season_number INTEGER NOT NULL,
        tmdb_id INTEGER,
        name TEXT,
        overview TEXT,
        air_date TEXT,
        poster_path TEXT,
        total_episodes INTEGER NOT NULL DEFAULT 0,
        UNIQUE (media_item_id, season_number)
      );

      CREATE INDEX IF NOT EXISTS ix_seasons_media ON seasons(media_item_id);

      CREATE TABLE IF NOT EXISTS episodes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        season_id INTEGER NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
        episode_number INTEGER NOT NULL,
        tmdb_id INTEGER,
        name TEXT,
        overview TEXT,
        air_date TEXT,
        runtime INTEGER,
        still_path TEXT,
        watched INTEGER NOT NULL DEFAULT 0 CHECK (watched IN (0, 1)),
        watched_at TEXT,
        UNIQUE (season_id, episode_number)
      );

      CREATE INDEX IF NOT EXISTS ix_episodes_season ON episodes(season_id);
      CREATE INDEX IF NOT EXISTS ix_episodes_watched ON episodes(watched);

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
];

export const LATEST_DB_VERSION = MIGRATIONS[MIGRATIONS.length - 1]?.version ?? 0;

export async function getUserVersion(db: SqlExecutor): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

/**
 * Aplica as migrações pendentes. Cada migração roda em uma transação para não
 * deixar o banco em estado parcial. Retorna a versão final.
 */
export async function migrate(db: SqlExecutor): Promise<number> {
  let current = await getUserVersion(db);
  for (const migration of MIGRATIONS) {
    if (migration.version <= current) continue;
    await db.withTransactionAsync(async () => {
      await db.execAsync(migration.statements);
      await db.execAsync(`PRAGMA user_version = ${migration.version}`);
    });
    current = migration.version;
  }
  return current;
}
