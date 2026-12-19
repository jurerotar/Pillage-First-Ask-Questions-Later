import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  prepareTestDatabase,
} from '@pillage-first/api/testing';
import { buildingIdSchema } from '@pillage-first/types/models/building';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { getBookmarks, updateBookmark } from '../bookmark-controllers';
import { createControllerArgs } from './utils/controller-args';

const read = (database: DbFacade, villageId: number) =>
  getBookmarks(
    database,
    createControllerArgs<'/villages/:villageId/bookmarks'>({
      path: { villageId },
    }),
  );

const save = (database: DbFacade, villageId: number, tab: string) =>
  updateBookmark(
    database,
    createControllerArgs<'/villages/:villageId/bookmarks/:buildingId', 'patch'>(
      {
        path: { villageId, buildingId: 'MARKETPLACE' },
        body: { tab },
      },
    ),
  );

const storedCount = (database: DbFacade) =>
  database.selectValue({
    sql: 'SELECT COUNT(*) FROM bookmarks;',
    schema: z.number(),
  });

describe('bookmark-controllers', () => {
  test('returns defaults for every building without storing rows', async () => {
    using database = await prepareTestDatabase();

    expect(read(database, 1)).toEqual(
      Object.fromEntries(buildingIdSchema.options.map((id) => [id, 'default'])),
    );
    expect(storedCount(database)).toBe(0);
  });

  test('stores only overrides and resets them independently per village', async () => {
    using database = await prepareTestDatabase();
    const { id } = createTestVillage(database, 'Second village');
    const defaults = read(database, id);

    save(database, 1, 'trade');
    expect(read(database, id)).toEqual(defaults);

    save(database, id, 'trade');
    save(database, id, 'send-resources');

    expect(storedCount(database)).toBe(2);
    expect(read(database, id)).toEqual({
      ...defaults,
      MARKETPLACE: 'send-resources',
    });

    save(database, id, 'default');
    save(database, id, 'default');

    expect(storedCount(database)).toBe(1);
    expect(read(database, id)).toEqual(defaults);
    expect(read(database, 1).MARKETPLACE).toBe('trade');
  });
});
