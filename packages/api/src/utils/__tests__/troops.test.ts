import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  prepareTestDatabase,
  setTestWoundedTroopAmount,
} from '@pillage-first/api/testing';
import type { TroopAmounts } from '@pillage-first/types/models/troop';
import type { Unit } from '@pillage-first/types/models/unit';
import { addTroops, removeTroops, removeWoundedTroops } from '../troops';

describe('troop-queries', () => {
  test('bulk wounded removals combine repeated units before deleting depleted rows', async () => {
    using database = await prepareTestDatabase();
    const villageId = database.selectValue({
      sql: 'SELECT id FROM villages LIMIT 1',
      schema: z.number(),
    })!;
    setTestWoundedTroopAmount(database, villageId, 'LEGIONNAIRE', 10, 1000);
    setTestWoundedTroopAmount(database, villageId, 'PRAETORIAN', 20, 1000);

    removeWoundedTroops(database, [
      { villageId, unitId: 'LEGIONNAIRE', amount: 4 },
      { villageId, unitId: 'PRAETORIAN', amount: 5 },
      { villageId, unitId: 'LEGIONNAIRE', amount: 6 },
    ]);

    expect(
      database.selectObjects({
        sql: `SELECT unit, amount FROM wounded_troops
        JOIN unit_ids ON unit_ids.id = wounded_troops.unit_id
        WHERE village_id = $village_id AND unit IN ('LEGIONNAIRE', 'PRAETORIAN')`,
        bind: { $village_id: villageId },
        schema: z.object({ unit: z.string(), amount: z.number() }),
      }),
    ).toStrictEqual([{ unit: 'PRAETORIAN', amount: 15 }]);
  });

  describe(addTroops, () => {
    test('adds multiple units to existing stacks from the same source', async () => {
      using database = await prepareTestDatabase();

      const [tileId, sourceTileId] = database.selectValues({
        sql: 'SELECT id FROM tiles WHERE id NOT IN (SELECT tile_id FROM troops) ORDER BY id LIMIT 2',
        schema: z.number(),
      });

      addTroops(database, tileId, sourceTileId, { LEGIONNAIRE: 10 });

      addTroops(database, tileId, sourceTileId, {
        LEGIONNAIRE: 8,
        PRAETORIAN: 4,
      });

      const amounts = database.selectValues({
        sql: `
          SELECT t.amount
          FROM troops t
          JOIN unit_ids u ON u.id = t.unit_id
          WHERE t.tile_id = $tile AND t.source_tile_id = $source
          ORDER BY u.unit
        `,
        bind: { $tile: tileId, $source: sourceTileId },
        schema: z.number(),
      });

      expect(amounts).toEqual([18, 4]);
    });

    test('should insert new troops', async () => {
      using database = await prepareTestDatabase();

      const tileId = database.selectValue({
        sql: 'SELECT id FROM tiles WHERE id NOT IN (SELECT tile_id FROM troops) ORDER BY id LIMIT 1;',
        schema: z.number(),
      })!;

      const sourceTileId = tileId;
      const troops: TroopAmounts = { LEGIONNAIRE: 10 };

      addTroops(database, tileId, sourceTileId, troops);

      const result = database.selectValue({
        sql: `
          SELECT
            amount
          FROM
            troops
          WHERE
            tile_id = $tile_id
            AND source_tile_id = $source_tile_id
            AND unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id)
        `,
        bind: {
          $tile_id: tileId,
          $source_tile_id: sourceTileId,
          $unit_id: 'LEGIONNAIRE',
        },
        schema: z.number(),
      });

      expect(result).toBe(10);
    });

    test('should update existing troops on conflict', async () => {
      using database = await prepareTestDatabase();

      const tileId = database.selectValue({
        sql: 'SELECT id FROM tiles WHERE id NOT IN (SELECT tile_id FROM troops) ORDER BY id LIMIT 1;',
        schema: z.number(),
      })!;

      const sourceTileId = tileId;
      const unitId: Unit['id'] = 'LEGIONNAIRE';

      // First add
      addTroops(database, tileId, sourceTileId, { [unitId]: 10 });

      // Second add
      addTroops(database, tileId, sourceTileId, { [unitId]: 5 });

      const result = database.selectValue({
        sql: `
          SELECT
            amount
          FROM
            troops
          WHERE
            tile_id = $tile_id
            AND source_tile_id = $source_tile_id
            AND unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id)
        `,
        bind: {
          $tile_id: tileId,
          $source_tile_id: sourceTileId,
          $unit_id: unitId,
        },
        schema: z.number(),
      });

      expect(result).toBe(15);
    });

    test('should handle multiple unit types in a single call', async () => {
      using database = await prepareTestDatabase();

      const tileId = database.selectValue({
        sql: 'SELECT id FROM tiles WHERE id NOT IN (SELECT tile_id FROM troops) ORDER BY id LIMIT 1;',
        schema: z.number(),
      })!;

      const sourceTileId = tileId;

      const troopsToAdd: TroopAmounts = {
        LEGIONNAIRE: 10,
        PRAETORIAN: 20,
        IMPERIAN: 30,
      };

      addTroops(database, tileId, sourceTileId, troopsToAdd);

      const checkTroops = (unitId: Unit['id'], expectedAmount: number) => {
        const result = database.selectValue({
          sql: `
            SELECT
              amount
            FROM
              troops
            WHERE
              tile_id = $tile_id
              AND source_tile_id = $source_tile_id
              AND unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id)
          `,
          bind: {
            $tile_id: tileId,
            $source_tile_id: sourceTileId,
            $unit_id: unitId,
          },
          schema: z.number(),
        });

        expect(result).toBe(expectedAmount);
      };

      checkTroops('LEGIONNAIRE', 10);
      checkTroops('PRAETORIAN', 20);
      checkTroops('IMPERIAN', 30);
    });

    test('should handle troops from different sources and targets', async () => {
      using database = await prepareTestDatabase();

      const [tileId, otherTileId] = database.selectValues({
        sql: 'SELECT id FROM tiles WHERE id NOT IN (SELECT tile_id FROM troops) ORDER BY id LIMIT 2;',
        schema: z.number(),
      });

      const unitId = 'LEGIONNAIRE';

      addTroops(database, tileId, tileId, { [unitId]: 10 });
      addTroops(database, otherTileId, tileId, { [unitId]: 20 });
      addTroops(database, tileId, otherTileId, { [unitId]: 30 });

      const checkTroops = (
        unitId: Unit['id'],
        tileId: number,
        sourceTileId: number,
        expectedAmount: number,
      ) => {
        const result = database.selectValue({
          sql: `
            SELECT
              amount
            FROM
              troops
            WHERE
              tile_id = $tile_id
              AND source_tile_id = $source_tile_id
              AND unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id)
          `,
          bind: {
            $tile_id: tileId,
            $source_tile_id: sourceTileId,
            $unit_id: unitId,
          },
          schema: z.number(),
        });

        expect(result).toBe(expectedAmount);
      };

      checkTroops('LEGIONNAIRE', tileId, tileId, 10);
      checkTroops('LEGIONNAIRE', otherTileId, tileId, 20);
      checkTroops('LEGIONNAIRE', tileId, otherTileId, 30);
    });
  });

  describe(removeTroops, () => {
    test('keeps removals separate for the same unit across sources and destinations', async () => {
      using database = await prepareTestDatabase();

      const [home, away] = database.selectValues({
        sql: 'SELECT id FROM tiles WHERE id NOT IN (SELECT tile_id FROM troops) ORDER BY id LIMIT 2',
        schema: z.number(),
      });

      const unitId = 'LEGIONNAIRE';

      addTroops(database, home, home, { [unitId]: 10 });
      addTroops(database, home, away, { [unitId]: 10 });
      addTroops(database, away, home, { [unitId]: 10 });

      removeTroops(database, home, home, { [unitId]: 5 });
      removeTroops(database, home, away, { [unitId]: 10 });
      removeTroops(database, away, home, { [unitId]: 1 });

      const remaining = database.selectObjects({
        sql: `
          SELECT tile_id, source_tile_id, amount
          FROM troops
          WHERE tile_id IN ($home, $away)
          ORDER BY tile_id
        `,
        bind: { $home: home, $away: away },
        schema: z.strictObject({
          tile_id: z.number(),
          source_tile_id: z.number(),
          amount: z.number(),
        }),
      });

      expect(remaining).toEqual([
        { tile_id: home, source_tile_id: home, amount: 5 },
        { tile_id: away, source_tile_id: home, amount: 9 },
      ]);
    });

    test('should subtract troops', async () => {
      using database = await prepareTestDatabase();

      const tileId = database.selectValue({
        sql: 'SELECT id FROM tiles WHERE id NOT IN (SELECT tile_id FROM troops) ORDER BY id LIMIT 1;',
        schema: z.number(),
      })!;

      const sourceTileId = tileId;
      const unitId: Unit['id'] = 'LEGIONNAIRE';

      // Setup
      addTroops(database, tileId, sourceTileId, { [unitId]: 10 });

      // Remove
      removeTroops(database, tileId, sourceTileId, { [unitId]: 4 });

      const result = database.selectValue({
        sql: `
          SELECT
            amount
          FROM
            troops
          WHERE
            tile_id = $tile_id
            AND source_tile_id = $source_tile_id
            AND unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id)
        `,
        bind: {
          $tile_id: tileId,
          $source_tile_id: sourceTileId,
          $unit_id: unitId,
        },
        schema: z.number(),
      });

      expect(result).toBe(6);
    });

    test('should delete troops if amount reaches 0', async () => {
      using database = await prepareTestDatabase();

      const tileId = database.selectValue({
        sql: 'SELECT id FROM tiles WHERE id NOT IN (SELECT tile_id FROM troops) ORDER BY id LIMIT 1;',
        schema: z.number(),
      })!;

      const sourceTileId = tileId;
      const unitId: Unit['id'] = 'LEGIONNAIRE';

      // Setup
      addTroops(database, tileId, sourceTileId, { [unitId]: 10 });

      // Remove exact amount
      removeTroops(database, tileId, sourceTileId, { [unitId]: 10 });

      const result = database.selectValue({
        sql: `
          SELECT
            amount
          FROM
            troops
          WHERE
            tile_id = $tile_id
            AND source_tile_id = $source_tile_id
            AND unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id)
        `,
        bind: {
          $tile_id: tileId,
          $source_tile_id: sourceTileId,
          $unit_id: unitId,
        },
        schema: z.number(),
      });

      expect(result).toBeUndefined();
    });

    test('should delete troops if amount reaches negative (though should not happen)', async () => {
      using database = await prepareTestDatabase();

      const tileId = database.selectValue({
        sql: 'SELECT id FROM tiles WHERE id NOT IN (SELECT tile_id FROM troops) ORDER BY id LIMIT 1;',
        schema: z.number(),
      })!;

      const sourceTileId = tileId;
      const unitId: Unit['id'] = 'LEGIONNAIRE';

      // Setup
      addTroops(database, tileId, sourceTileId, { [unitId]: 10 });

      // Remove more than available
      removeTroops(database, tileId, sourceTileId, { [unitId]: 15 });

      const result = database.selectValue({
        sql: `
          SELECT
            amount
          FROM
            troops
          WHERE
            tile_id = $tile_id
            AND source_tile_id = $source_tile_id
            AND unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id)
        `,
        bind: {
          $tile_id: tileId,
          $source_tile_id: sourceTileId,
          $unit_id: unitId,
        },
        schema: z.number(),
      });

      expect(result).toBeUndefined();
    });

    test('removes multiple unit types including depleted stacks', async () => {
      using database = await prepareTestDatabase();

      const tileId = database.selectValue({
        sql: 'SELECT id FROM tiles WHERE id NOT IN (SELECT tile_id FROM troops) ORDER BY id LIMIT 1;',
        schema: z.number(),
      })!;

      const sourceTileId = tileId;

      // Setup
      addTroops(database, tileId, sourceTileId, {
        LEGIONNAIRE: 10,
        PRAETORIAN: 20,
      });

      const check = (unitId: Unit['id']) => {
        return database.selectValue({
          sql: `
            SELECT
              amount
            FROM
              troops
            WHERE
              tile_id = $tile_id
              AND source_tile_id = $source_tile_id
              AND unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id)
          `,
          bind: {
            $tile_id: tileId,
            $source_tile_id: sourceTileId,
            $unit_id: unitId,
          },
          schema: z.number(),
        });
      };

      expect(check('LEGIONNAIRE')).toBe(10);
      expect(check('PRAETORIAN')).toBe(20);

      // Remove some of each
      removeTroops(database, tileId, sourceTileId, {
        LEGIONNAIRE: 5,
        PRAETORIAN: 20,
      });

      expect(check('LEGIONNAIRE')).toBe(5);
      expect(check('PRAETORIAN')).toBeUndefined();
    });

    test('should be a no-op if removing troops that do not exist', async () => {
      using database = await prepareTestDatabase();

      const tileId = database.selectValue({
        sql: 'SELECT id FROM tiles WHERE id NOT IN (SELECT tile_id FROM troops) ORDER BY id LIMIT 1;',
        schema: z.number(),
      })!;

      const sourceTileId = tileId;

      // Attempt to remove non-existent troops
      removeTroops(database, tileId, sourceTileId, { LEGIONNAIRE: 10 });

      const result = database.selectValue({
        sql: `
          SELECT
            amount
          FROM
            troops
          WHERE
            tile_id = $tile_id
            AND source_tile_id = $source_tile_id
            AND unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id)
        `,
        bind: {
          $tile_id: tileId,
          $source_tile_id: sourceTileId,
          $unit_id: 'LEGIONNAIRE',
        },
        schema: z.number(),
      });

      expect(result).toBeUndefined();
    });
  });
});
