export type SqliteParam = string | number | null;

export interface SqliteDriver {
  execSync(sql: string): void;
  runSync(sql: string, params?: SqliteParam[]): void;
  getFirstSync<T>(sql: string, params?: SqliteParam[]): T | null;
  getAllSync<T>(sql: string, params?: SqliteParam[]): T[];
  withTransactionSync(fn: () => void): void;
}
