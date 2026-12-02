import { DatabaseSync } from 'node:sqlite';

import type { SqlBindValue, SqlExecutor, SqlRunResult } from '@/database/executor';
import { toBindParams } from '@/database/executor';
import { migrate } from '@/database/migrations';

export interface NodeTestDatabase extends SqlExecutor {
  filename: string;
  close: () => void;
}

class NodeSqliteExecutor implements SqlExecutor {
  constructor(
    private readonly database: DatabaseSync,
    public readonly filename: string = ':memory:'
  ) {}

  async execAsync(sql: string): Promise<void> {
    this.database.exec(sql);
  }

  async runAsync(sql: string, params?: readonly SqlBindValue[]): Promise<SqlRunResult> {
    const statement = this.database.prepare(sql);
    const result = statement.run(...toBindParams(params));
    return {
      lastInsertRowId: Number(result.lastInsertRowid),
      changes: Number(result.changes),
    };
  }

  async getAllAsync<T>(sql: string, params?: readonly SqlBindValue[]): Promise<T[]> {
    const statement = this.database.prepare(sql);
    return statement.all(...toBindParams(params)) as T[];
  }

  async getFirstAsync<T>(
    sql: string,
    params?: readonly SqlBindValue[]
  ): Promise<T | null> {
    const statement = this.database.prepare(sql);
    const row = statement.get(...toBindParams(params));
    return (row as T | undefined) ?? null;
  }

  async withTransactionAsync<T>(task: () => Promise<T>): Promise<T> {
    this.database.exec('BEGIN');
    try {
      const result = await task();
      this.database.exec('COMMIT');
      return result;
    } catch (error) {
      this.database.exec('ROLLBACK');
      throw error;
    }
  }

  close(): void {
    this.database.close();
  }
}

export function createNodeDatabase(filename = ':memory:'): NodeTestDatabase {
  const database = new DatabaseSync(filename);
  database.exec('PRAGMA foreign_keys = ON');
  return new NodeSqliteExecutor(database, filename);
}

export async function createMigratedDatabase(
  filename = ':memory:'
): Promise<NodeTestDatabase> {
  const db = createNodeDatabase(filename);
  await migrate(db);
  return db;
}
