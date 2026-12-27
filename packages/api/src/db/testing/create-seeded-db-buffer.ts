import type { Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import { serverMock } from '@pillage-first/mocks/server';
import { createDbFacade } from '@pillage-first/utils/facades/database';
import { migrateAndSeed } from '../index';

export const createSeededDbBuffer = (sqlite3: Sqlite3Static): Uint8Array => {
  const oo1Db = new sqlite3.oo1.DB(':memory:', 'c');
  const database = createDbFacade(oo1Db);

  try {
    database.execMulti({
      sql: `
      PRAGMA page_size = 4096;
      PRAGMA locking_mode = EXCLUSIVE;
      PRAGMA journal_mode = OFF;
      PRAGMA synchronous = OFF;
      PRAGMA foreign_keys = OFF;
      PRAGMA temp_store = MEMORY;
      PRAGMA cache_spill = OFF;
      PRAGMA count_changes = OFF;
      PRAGMA cache_size = -2000;
      PRAGMA secure_delete = OFF;
    `,
    });

    migrateAndSeed(database, serverMock);

    return sqlite3.capi.sqlite3_js_db_export(oo1Db.pointer!, 'main');
  } finally {
    database.close();
    oo1Db.close();
  }
};
