import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  prepareTestDatabase,
  setTestWoundedTroopAmount,
} from '@pillage-first/api/testing';
import type { Troop } from '@pillage-first/types/models/troop';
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
    test('should insert new troops', async () => {
      using database = await prepareTestDatabase();

      const tileId = database.selectValue({
        sql: 'SELECT id FROM tiles WHERE id NOT IN (SELECT tile_id FROM troops) ORDER BY id LIMIT 1;',
        schema: z.number(),
      })!;

      const sourceTileId = tileId;
      const troops: Troop[] = [
        {
          unitId: 'LEGIONNAIRE',
          amount: 10,
          tileId,
          sourceTileId,
        },
      ];

      addTroops(database, troops);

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
      addTroops(database, [{ unitId, amount: 10, tileId, sourceTileId }]);

      // Second add
      addTroops(database, [{ unitId, amount: 5, tileId, sourceTileId }]);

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

      const troopsToAdd: Troop[] = [
        {
          unitId: 'LEGIONNAIRE',
          amount: 10,
          tileId,
          sourceTileId,
        },
        {
          unitId: 'PRAETORIAN',
          amount: 20,
          tileId,
          sourceTileId,
        },
        {
          unitId: 'IMPERIAN',
          amount: 30,
          tileId,
          sourceTileId,
        },
      ];

      addTroops(database, troopsToAdd);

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

      const troopsToAdd: Troop[] = [
        { unitId: 'LEGIONNAIRE', amount: 10, tileId, sourceTileId: tileId },
        {
          unitId: 'LEGIONNAIRE',
          amount: 20,
          tileId: otherTileId,
          sourceTileId: tileId,
        },
        {
          unitId: 'LEGIONNAIRE',
          amount: 30,
          tileId,
          sourceTileId: otherTileId,
        },
      ];

      addTroops(database, troopsToAdd);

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
    test('should subtract troops', async () => {
      using database = await prepareTestDatabase();

      const tileId = database.selectValue({
        sql: 'SELECT id FROM tiles WHERE id NOT IN (SELECT tile_id FROM troops) ORDER BY id LIMIT 1;',
        schema: z.number(),
      })!;

      const sourceTileId = tileId;
      const unitId: Unit['id'] = 'LEGIONNAIRE';

      // Setup
      addTroops(database, [{ unitId, amount: 10, tileId, sourceTileId }]);

      // Remove
      removeTroops(database, [{ unitId, amount: 4, tileId, sourceTileId }]);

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
      addTroops(database, [{ unitId, amount: 10, tileId, sourceTileId }]);

      // Remove exact amount
      removeTroops(database, [{ unitId, amount: 10, tileId, sourceTileId }]);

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
      addTroops(database, [{ unitId, amount: 10, tileId, sourceTileId }]);

      // Remove more than available
      removeTroops(database, [{ unitId, amount: 15, tileId, sourceTileId }]);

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

    test('should combine repeated entries when removing multiple unit types', async () => {
      using database = await prepareTestDatabase();

      const tileId = database.selectValue({
        sql: 'SELECT id FROM tiles WHERE id NOT IN (SELECT tile_id FROM troops) ORDER BY id LIMIT 1;',
        schema: z.number(),
      })!;

      const sourceTileId = tileId;

      // Setup
      addTroops(database, [
        {
          unitId: 'LEGIONNAIRE',
          amount: 10,
          tileId,
          sourceTileId,
        },
        {
          unitId: 'PRAETORIAN',
          amount: 20,
          tileId,
          sourceTileId,
        },
      ]);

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
      removeTroops(database, [
        {
          unitId: 'LEGIONNAIRE',
          amount: 5,
          tileId,
          sourceTileId,
        },
        {
          unitId: 'PRAETORIAN',
          amount: 8,
          tileId,
          sourceTileId,
        },
        {
          unitId: 'PRAETORIAN',
          amount: 12,
          tileId,
          sourceTileId,
        },
      ]);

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
      removeTroops(database, [
        {
          unitId: 'LEGIONNAIRE',
          amount: 10,
          tileId,
          sourceTileId,
        },
      ]);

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
