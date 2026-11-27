import type * as SQLiteType from 'expo-sqlite';
import { MIGRATIONS } from './schema';

const DB_NAME = 'nextorder.db';
const DB_LOCK_NAME = 'nextorder-sqlite-owner';

type Bind = string | number | null | Uint8Array;

interface LockLike {
  name: string;
  mode: 'exclusive' | 'shared';
}

interface LockManagerLike {
  request(
    name: string,
    options: { ifAvailable?: boolean; mode?: 'exclusive' | 'shared' },
    callback: (lock: LockLike | null) => Promise<void> | void,
  ): Promise<void>;
}

/** Raised when another browser tab already owns the local SQLite file. */
export class DatabaseBusyError extends Error {
  constructor() {
    super('NextOrder is already open in another browser tab. Close that tab, then refresh this one.');
    this.name = 'DatabaseBusyError';
  }
}

function isAccessHandleConflict(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /Access Handles cannot be created|another open Access Handle|Writable stream associated with the same file/i.test(message);
}

let dbPromise: Promise<SQLiteType.SQLiteDatabase> | null = null;
let webLockRelease: (() => void) | null = null;

/**
 * OPFS allows only one SyncAccessHandle per database file per browser origin.
 * A Web Lock elects a single owner tab so a second tab shows a friendly message
 * instead of crashing while trying to open the same file.
 */
async function acquireWebLock(): Promise<void> {
  const nav = (globalThis as typeof globalThis & {
    navigator?: { locks?: LockManagerLike };
  }).navigator;
  const locks = nav?.locks;
  if (!locks?.request) return;

  await new Promise<void>((resolve, reject) => {
    let release = () => {};
    const held = new Promise<void>((done) => { release = done; });

    const request = locks.request(
      DB_LOCK_NAME,
      { ifAvailable: true, mode: 'exclusive' },
      async (lock) => {
        if (!lock) {
          reject(new DatabaseBusyError());
          return;
        }
        webLockRelease = release;
        resolve();
        // Keep the lock for this tab's lifetime. It is released automatically
        // when the page is closed or when deleteDatabaseFile() runs.
        await held;
      },
    );
    // The request stays pending while the lock is held; that is intentional.
    request.catch(() => undefined);
  });
}

async function initialize(): Promise<SQLiteType.SQLiteDatabase> {
  await acquireWebLock();
  try {
    // Lazy import keeps web/native bundles clean; the module initializes its own
    // worker on first open. Metro sends COOP/COEP headers so SharedArrayBuffer
    // works on web (see metro.config.js).
    const SQLite = await import('expo-sqlite');
    const db = await SQLite.openDatabaseAsync(DB_NAME);
    await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    await migrate(db);
    return db;
  } catch (error) {
    webLockRelease?.();
    webLockRelease = null;
    // Older browsers without Web Locks still surface the raw OPFS conflict.
    throw isAccessHandleConflict(error) ? new DatabaseBusyError() : error;
  }
}

async function migrate(db: SQLiteType.SQLiteDatabase): Promise<void> {
  await db.execAsync('CREATE TABLE IF NOT EXISTS schema_meta (version INTEGER NOT NULL);');
  const current = await db.getFirstAsync<{ version: number }>('SELECT version FROM schema_meta LIMIT 1');
  let version = current?.version ?? 0;

  const pending = MIGRATIONS.filter((m) => m.version > version).sort((a, b) => a.version - b.version);
  for (const migration of pending) {
    await db.withTransactionAsync(async () => {
      for (const statement of migration.statements) {
        await db.execAsync(statement);
      }
      await db.runAsync('DELETE FROM schema_meta');
      await db.runAsync('INSERT INTO schema_meta (version) VALUES (?)', [migration.version]);
    });
    version = migration.version;
  }
}

export async function getDb(): Promise<SQLiteType.SQLiteDatabase> {
  // A single promise per JS realm prevents Fast Refresh from opening a second
  // OPFS handle on web ("Access Handles cannot be created..." error).
  const globalRef = globalThis as typeof globalThis & {
    __nextorderDbPromise?: Promise<SQLiteType.SQLiteDatabase>;
  };
  if (!globalRef.__nextorderDbPromise) {
    const pending = initialize();
    globalRef.__nextorderDbPromise = pending;
    // Allow a later retry after a failed open (for example, after closing the
    // other tab), instead of caching a rejected promise forever.
    pending.catch(() => {
      if (globalRef.__nextorderDbPromise === pending) {
        globalRef.__nextorderDbPromise = undefined;
      }
    });
  }
  dbPromise = globalRef.__nextorderDbPromise;
  return dbPromise;
}

export async function all<T = Record<string, unknown>>(sql: string, params: Bind[] = []): Promise<T[]> {
  const db = await getDb();
  return db.getAllAsync<T>(sql, ...params) as Promise<T[]>;
}

export async function first<T = Record<string, unknown>>(sql: string, params: Bind[] = []): Promise<T | null> {
  const db = await getDb();
  return (await db.getFirstAsync<T>(sql, ...params)) ?? null;
}

export async function run(sql: string, params: Bind[] = []): Promise<number> {
  const db = await getDb();
  const result = await db.runAsync(sql, ...params);
  return result.changes;
}

export async function exec(sql: string): Promise<void> {
  const db = await getDb();
  await db.execAsync(sql);
}

export async function transaction(work: () => Promise<void>): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(work);
}

export async function count(sql: string, params: Bind[] = []): Promise<number> {
  const row = await first<{ c: number }>(sql, params);
  return row?.c ?? 0;
}

export async function deleteDatabaseFile(): Promise<void> {
  const db = await getDb();
  await db.closeAsync();
  const SQLite = await import('expo-sqlite');
  await SQLite.deleteDatabaseAsync(DB_NAME);
  webLockRelease?.();
  webLockRelease = null;
  dbPromise = null;
  (globalThis as typeof globalThis & { __nextorderDbPromise?: Promise<SQLiteType.SQLiteDatabase> }).__nextorderDbPromise = undefined;
}
