import * as SQLite from 'expo-sqlite';

import type { SqlExecutor, SqlRunResult } from '@/database/executor';
import { toBindParams } from '@/database/executor';
import { migrate } from '@/database/migrations';

export const DATABASE_NAME = 'epilog.db';

class ExpoSqliteExecutor implements SqlExecutor {
  constructor(private readonly database: SQLite.SQLiteDatabase) {}

  async execAsync(sql: string): Promise<void> {
    await this.database.execAsync(sql);
  }

  async runAsync(sql: string, params?: readonly unknown[]): Promise<SqlRunResult> {
    const result = await this.database.runAsync(sql, toBindParams(params));
    return {
      lastInsertRowId: Number(result.lastInsertRowId),
      changes: Number(result.changes),
    };
  }

  async getAllAsync<T>(sql: string, params?: readonly unknown[]): Promise<T[]> {
    return this.database.getAllAsync<T>(sql, toBindParams(params));
  }

  async getFirstAsync<T>(sql: string, params?: readonly unknown[]): Promise<T | null> {
    const row = await this.database.getFirstAsync<T>(sql, toBindParams(params));
    return row ?? null;
  }

  async withTransactionAsync<T>(task: () => Promise<T>): Promise<T> {
    let result: T | undefined;
    await this.database.withTransactionAsync(async () => {
      result = await task();
    });
    return result as T;
  }
}

let instance: Promise<SqlExecutor> | null = null;

/**
 * Abre o banco do aplicativo uma única vez por sessão e aplica as migrações.
 * WAL melhora leitura/escrita concorrente; foreign_keys garante integridade
 * referencial em cascata (remover um título remove temporadas e episódios).
 */
export async function openAppDatabase(): Promise<SqlExecutor> {
  if (!instance) {
    instance = (async () => {
      const database = await SQLite.openDatabaseAsync(DATABASE_NAME);
      await database.execAsync('PRAGMA journal_mode = WAL;');
      await database.execAsync('PRAGMA foreign_keys = ON;');
      const executor = new ExpoSqliteExecutor(database);
      await migrate(executor);
      return executor;
    })().catch((error) => {
      instance = null;
      throw error;
    });
  }
  return instance;
}
