import type { SqlExecutor } from './executor';

export interface Migration {
  version: number;
  name: string;
  statements: string;
  rebuildForeignKeys?: boolean;
}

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
  {
    version: 2,
    name: 'episódios enriquecidos',
    statements: `
      ALTER TABLE episodes ADD COLUMN user_rating REAL;
      ALTER TABLE episodes ADD COLUMN notes TEXT;
    `,
  },
  {
    version: 3,
    name: 'histórico de visualizações',
    statements: `
      CREATE TABLE IF NOT EXISTS watch_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        media_item_id INTEGER NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
        episode_id INTEGER REFERENCES episodes(id) ON DELETE CASCADE,
        watched_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS ix_watch_history_media
        ON watch_history(media_item_id);
      CREATE INDEX IF NOT EXISTS ix_watch_history_episode
        ON watch_history(episode_id);
      CREATE INDEX IF NOT EXISTS ix_watch_history_watched_at
        ON watch_history(watched_at DESC);

      -- Backfill: cada episódio já assistido vira uma visualização inicial.
      INSERT INTO watch_history (media_item_id, episode_id, watched_at, created_at)
      SELECT s.media_item_id,
             e.id,
             COALESCE(e.watched_at, m.last_watched_at, m.date_added),
             m.created_at
        FROM episodes e
        JOIN seasons s ON s.id = e.season_id
        JOIN media_items m ON m.id = s.media_item_id
       WHERE e.watched = 1
         AND NOT EXISTS (
           SELECT 1 FROM watch_history w WHERE w.episode_id = e.id
         );

      -- Backfill: filmes concluídos viram uma visualização na data de conclusão.
      INSERT INTO watch_history (media_item_id, episode_id, watched_at, created_at)
      SELECT m.id,
             NULL,
             COALESCE(m.completed_at, m.last_watched_at, m.date_added),
             m.created_at
        FROM media_items m
       WHERE m.media_type = 'movie'
         AND m.status = 'COMPLETED'
         AND NOT EXISTS (
           SELECT 1 FROM watch_history w
            WHERE w.media_item_id = m.id AND w.episode_id IS NULL
         );
    `,
  },
  {
    version: 4,
    name: 'avaliação e anotações do título',
    statements: `
      ALTER TABLE media_items ADD COLUMN user_rating REAL;
      ALTER TABLE media_items ADD COLUMN notes TEXT;

      -- Unifica a escala: avaliações antigas de episódios (0,5–5,0) passam
      -- para a escala de 10 pontos usada pela média automática das séries.
      UPDATE episodes
         SET user_rating = ROUND(user_rating * 2, 1)
       WHERE user_rating IS NOT NULL
         AND user_rating <= 5.0;
    `,
  },
  {
    version: 5,
    name: 'nota IMDb',
    statements: `
      ALTER TABLE media_items ADD COLUMN imdb_id TEXT;
      ALTER TABLE media_items ADD COLUMN imdb_rating REAL;
    `,
  },
  {
    version: 6,
    name: 'IMDb por episódio, provedores e recomendações externas',
    statements: `
      ALTER TABLE episodes ADD COLUMN imdb_rating REAL;
      ALTER TABLE media_items ADD COLUMN watch_providers_json TEXT;

      CREATE TABLE IF NOT EXISTS external_recommendations_cache (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
        source_title TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (media_type, source_title)
      );

      CREATE INDEX IF NOT EXISTS ix_external_recommendations_lookup
        ON external_recommendations_cache(media_type, source_title);
    `,
  },
  {
    version: 7,
    name: 'ciclos de rewatch',
    rebuildForeignKeys: true,
    statements: `
      CREATE TABLE media_items_v7 (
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
          CHECK (status IN ('PLANNED', 'WATCHING', 'COMPLETED', 'PAUSED', 'DROPPED', 'REWATCHING')),
        production_status TEXT,
        total_seasons INTEGER,
        is_manual INTEGER NOT NULL DEFAULT 0 CHECK (is_manual IN (0, 1)),
        date_added TEXT NOT NULL,
        completed_at TEXT,
        last_activity_at TEXT NOT NULL,
        last_watched_at TEXT,
        metadata_updated_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        user_rating REAL,
        notes TEXT,
        imdb_id TEXT,
        imdb_rating REAL,
        watch_providers_json TEXT,
        rewatch_count INTEGER NOT NULL DEFAULT 0 CHECK (rewatch_count >= 0)
      );

      INSERT INTO media_items_v7 (
        id, tmdb_id, media_type, title, original_title, overview, poster_path, release_year,
        genres, runtime, status, production_status, total_seasons, is_manual, date_added,
        completed_at, last_activity_at, last_watched_at, metadata_updated_at, created_at, updated_at,
        user_rating, notes, imdb_id, imdb_rating, watch_providers_json
      )
      SELECT
        id, tmdb_id, media_type, title, original_title, overview, poster_path, release_year,
        genres, runtime, status, production_status, total_seasons, is_manual, date_added,
        completed_at, last_activity_at, last_watched_at, metadata_updated_at, created_at, updated_at,
        user_rating, notes, imdb_id, imdb_rating, watch_providers_json
      FROM media_items;

      DROP TABLE media_items;

      ALTER TABLE media_items_v7 RENAME TO media_items;

      CREATE UNIQUE INDEX IF NOT EXISTS ux_media_tmdb
        ON media_items(media_type, tmdb_id)
        WHERE tmdb_id IS NOT NULL;

      CREATE UNIQUE INDEX IF NOT EXISTS ux_media_manual_title
        ON media_items(media_type, lower(title), COALESCE(release_year, -1))
        WHERE tmdb_id IS NULL AND is_manual = 1;

      CREATE INDEX IF NOT EXISTS ix_media_status ON media_items(status);
      CREATE INDEX IF NOT EXISTS ix_media_type ON media_items(media_type);
      CREATE INDEX IF NOT EXISTS ix_media_last_activity ON media_items(last_activity_at);
    `,
  },
];

export const LATEST_DB_VERSION = MIGRATIONS[MIGRATIONS.length - 1]?.version ?? 0;

export async function getUserVersion(db: SqlExecutor): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

export async function migrate(db: SqlExecutor): Promise<number> {
  let current = await getUserVersion(db);
  for (const migration of MIGRATIONS) {
    if (migration.version <= current) continue;

    if (migration.rebuildForeignKeys) {
      await db.execAsync('PRAGMA foreign_keys = OFF');
    }
    try {
      await db.withTransactionAsync(async () => {
        await db.execAsync(migration.statements);
        await db.execAsync(`PRAGMA user_version = ${migration.version}`);
      });
      if (migration.rebuildForeignKeys) {
        const violations = await db.getAllAsync<{ table: string }>('PRAGMA foreign_key_check');
        if (violations.length > 0) {
          throw new Error('A migração do banco de dados quebrou referências entre tabelas.');
        }
      }
    } finally {
      if (migration.rebuildForeignKeys) {
        await db.execAsync('PRAGMA foreign_keys = ON');
      }
    }
    current = migration.version;
  }
  return current;
}
