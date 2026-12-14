import * as SQLite from "expo-sqlite";
import type { SqliteDriver, SqliteParam } from "./sqliteTypes";

export function createExpoSqliteDriver(dbName = "swango.db"): SqliteDriver {
  const db = SQLite.openDatabaseSync(dbName);
  return {
    execSync(sql: string) {
      db.execSync(sql);
    },
    runSync(sql: string, params: SqliteParam[] = []) {
      db.runSync(sql, params);
    },
    getFirstSync<T>(sql: string, params: SqliteParam[] = []): T | null {
      return db.getFirstSync<T>(sql, params) ?? null;
    },
    getAllSync<T>(sql: string, params: SqliteParam[] = []): T[] {
      return db.getAllSync<T>(sql, params);
    },
    withTransactionSync(fn: () => void) {
      db.withTransactionSync(fn);
    },
  };
}
