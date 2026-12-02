/**
 * Abstração mínima de acesso a SQLite.
 *
 * O aplicativo usa o expo-sqlite em produção e o módulo nativo `node:sqlite`
 * nos testes automatizados. Manter esta interface pequena permite testar as
 * migrações, consultas e transações reais sem depender de um dispositivo.
 */
export type SqlBindValue = string | number | null;

export interface SqlRunResult {
  lastInsertRowId: number;
  changes: number;
}

export interface SqlExecutor {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: readonly SqlBindValue[]): Promise<SqlRunResult>;
  getAllAsync<T>(sql: string, params?: readonly SqlBindValue[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, params?: readonly SqlBindValue[]): Promise<T | null>;
  withTransactionAsync<T>(task: () => Promise<T>): Promise<T>;
}

export function toBindValue(value: unknown): SqlBindValue {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number') return value;
  return String(value);
}

export function toBindParams(params?: readonly unknown[]): SqlBindValue[] {
  return (params ?? []).map(toBindValue);
}
