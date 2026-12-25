import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import { prepareTestDatabase } from '@pillage-first/api/testing';
import { encodeAppVersionToDatabaseUserVersion } from '@pillage-first/utils/version';
import { upgradeDb } from '../upgrade-db';

vi.mock('@pillage-first/utils/env', async (importOriginal) => {
  const { env } =
    await importOriginal<typeof import('@pillage-first/utils/env')>();

  return { env: { ...env, VERSION: '0.4.93' } };
});

describe('upgradeDb', () => {
  test('should add troops to farm list targets in 0.4.93', async () => {
    using database = await prepareTestDatabase();

    const previousVersion = encodeAppVersionToDatabaseUserVersion('0.4.92');

    const selectTableDefinition = () => {
      return database.selectValue({
        sql: "SELECT sql FROM sqlite_schema WHERE name = 'farm_list_tiles';",
        schema: z.string(),
      });
    };

    const newWorldDefinition = selectTableDefinition();

    database.execMulti({
      sql: `
        DROP TABLE farm_list_tiles;
        CREATE TABLE farm_list_tiles
        (
          farm_list_id INTEGER NOT NULL,
          tile_id INTEGER NOT NULL,

          PRIMARY KEY (farm_list_id, tile_id),
          FOREIGN KEY (farm_list_id) REFERENCES farm_lists (id) ON DELETE CASCADE,
          FOREIGN KEY (tile_id) REFERENCES tiles (id)
        ) STRICT, WITHOUT ROWID;
        CREATE INDEX idx_farm_list_tiles_tile_id ON farm_list_tiles(tile_id);
        INSERT INTO farm_lists (village_id, name) VALUES (1, 'My Farm List');
        PRAGMA user_version = ${previousVersion};
      `,
    });

    upgradeDb(database, previousVersion);

    expect(selectTableDefinition()).toBe(newWorldDefinition);
    expect(
      database.selectValues({
        sql: 'SELECT name FROM farm_lists;',
        schema: z.string(),
      }),
    ).toStrictEqual(['My Farm List']);
  });
});
