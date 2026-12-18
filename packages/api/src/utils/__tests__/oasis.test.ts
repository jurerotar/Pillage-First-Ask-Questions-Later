import { expect, test } from 'vitest';
import { z } from 'zod';
import { prepareTestDatabase } from '../../db/testing';
import { replenishAllOasisAnimals } from '../oasis';
import { getTileTroopRows } from '../troops';

test('each full clear scales the seeded population after the speed-adjusted delay', async () => {
  using db = await prepareTestDatabase();
  db.exec({ sql: 'UPDATE servers SET speed = 3' });
  const tileId = db.selectValue({
    sql: 'SELECT tile_id FROM oasis GROUP BY tile_id HAVING MAX(village_id) IS NULL LIMIT 1',
    schema: z.number(),
  })!;
  const bind = { $tile: tileId };
  const animals = () =>
    db.selectObjects({
      sql: 'SELECT unit_id, amount FROM troops WHERE tile_id = $tile AND source_tile_id = $tile ORDER BY unit_id',
      bind,
      schema: z.object({ unit_id: z.number(), amount: z.number() }),
    });
  const clears = () =>
    db.selectValue({
      sql: 'SELECT clear_count FROM oasis_animal_clears WHERE tile_id = $tile',
      bind,
      schema: z.number(),
    });
  const baseline = animals();
  const populationAfter = (clears: number) =>
    baseline.map(({ unit_id, amount }) => ({
      unit_id,
      amount: Math.round(amount * (1 + 0.1 * clears ** 0.8)),
    }));
  db.exec({
    sql: 'DELETE FROM troops WHERE id = (SELECT id FROM troops WHERE tile_id = $tile LIMIT 1)',
    bind,
  });
  expect(clears()).toBe(0);
  const start = Date.now();
  db.exec({ sql: 'DELETE FROM troops WHERE tile_id = $tile', bind });
  expect(clears()).toBe(1);
  const due = db.selectValue({
    sql: 'SELECT returns_at FROM oasis_animal_returns WHERE tile_id = $tile',
    bind,
    schema: z.number(),
  })!;
  expect(due - start).toBeCloseTo(4 * 3600000, -3);
  expect(getTileTroopRows(db, tileId, due - 1)).toEqual([]);
  getTileTroopRows(db, tileId + 1, due);
  expect(animals()).toEqual([]);
  expect(getTileTroopRows(db, tileId, due)).toHaveLength(baseline.length);
  expect(animals()).toEqual(populationAfter(1));
  db.exec({ sql: 'DELETE FROM troops WHERE tile_id = $tile', bind });
  expect(clears()).toBe(2);
  replenishAllOasisAnimals(db, due + 1000);
  expect(animals()).toEqual(populationAfter(2));
  expect(
    db.selectValue({
      sql: 'SELECT COUNT(*) FROM oasis_animal_returns WHERE tile_id = $tile',
      bind,
      schema: z.number(),
    }),
  ).toBe(0);
});
