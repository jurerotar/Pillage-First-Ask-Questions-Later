import { expect, test, vi } from 'vitest';
import {
  getTestVillage,
  prepareTestDatabase,
} from '@pillage-first/api/testing';
import { calculateResourceSiteResourcesAt } from '../../utils/resource-site';
import { getEffectIds } from '../effect-id-cache';

test('resource calculations load IDs once while reading current effects on every call', async () => {
  using database = await prepareTestDatabase();
  const { tileId } = getTestVillage(database);
  const now = Date.now();
  using selectValue = vi.spyOn(database, 'selectValue');

  const before = calculateResourceSiteResourcesAt(database, tileId, now);
  expect(selectValue).toHaveBeenCalledTimes(2);

  database.transaction((tx) => {
    tx.exec({
      sql: `UPDATE effects SET value = value + 100
            WHERE tile_id = $tile AND effect_id = $effect`,
      bind: { $tile: tileId, $effect: getEffectIds(tx).woodProduction },
    });
    const after = calculateResourceSiteResourcesAt(tx, tileId, now);
    expect(after.hourlyProduction.wood).toBeGreaterThan(
      before.hourlyProduction.wood,
    );
  });

  expect(selectValue).toHaveBeenCalledTimes(3);
});

test('resource queries use the IDs assigned to each game world', async () => {
  using first = await prepareTestDatabase();
  using second = await prepareTestDatabase();

  second.execMulti({
    sql: `
    CREATE TEMP TABLE effect_ids AS SELECT id + 1000 AS id, effect FROM main.effect_ids;
    CREATE TEMP VIEW effects AS
      SELECT id, effect_id + 1000 AS effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier
      FROM main.effects;
  `,
  });

  expect(getEffectIds(second).woodProduction).toBe(
    getEffectIds(first).woodProduction + 1000,
  );

  const { tileId } = getTestVillage(first);
  const now = Date.now();
  expect(calculateResourceSiteResourcesAt(second, tileId, now)).toEqual(
    calculateResourceSiteResourcesAt(first, tileId, now),
  );
});

test('rejects incomplete effect IDs before caching them', async () => {
  using database = await prepareTestDatabase();
  database.exec({
    sql: "CREATE TEMP TABLE effect_ids AS SELECT * FROM main.effect_ids WHERE effect <> 'woodProduction'",
  });

  expect(() => getEffectIds(database)).toThrow();
  database.exec({ sql: 'DROP TABLE temp.effect_ids' });
  expect(Object.isFrozen(getEffectIds(database))).toBe(true);
});
