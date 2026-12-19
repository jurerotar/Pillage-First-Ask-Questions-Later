import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
  setTestBuildingLevel,
} from '@pillage-first/api/testing';
import { createGameEventMock } from '@pillage-first/mocks/event';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { getVillageTileId } from '../../../../utils/village';
import { oasisOccupationMovementResolver } from '../troop-movement-oasis-occupation-resolver';
import { getTileIdByCoordinates } from './troop-movement-helpers';

describe('creation validation', () => {
  test('troopMovementOasisOccupation - rejects the movement if no free oasis occupation slots', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    database.exec({
      sql: 'UPDATE oasis SET village_id = null WHERE village_id = $village_id;',
      bind: { $village_id: villageId },
    });

    expect(
      getCreationRules(
        database,
        createGameEventMock('troopMovementOasisOccupation', {
          villageId,
          targetTileId: getTileIdByCoordinates(database, { x: 1, y: 1 }),
          troops: [{ unitId: 'HERO', amount: 1, tileId: 1, sourceTileId: 1 }],
        }),
      ).validate(Date.now()),
    ).toContain('No free oasis occupation slots available');
  });

  test('troopMovementOasisOccupation - accepts the movement if free oasis occupation slot exists', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    setTestBuildingLevel(database, villageId, 'HEROS_MANSION', 10);

    database.exec({
      sql: 'UPDATE oasis SET village_id = null WHERE village_id = $village_id;',
      bind: { $village_id: villageId },
    });

    expect(
      getCreationRules(
        database,
        createGameEventMock('troopMovementOasisOccupation', {
          villageId,
          targetTileId: getTileIdByCoordinates(database, { x: 1, y: 1 }),
          troops: [{ unitId: 'HERO', amount: 1, tileId: 1, sourceTileId: 1 }],
        }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('troopMovementOasisOccupation - rejects the movement if all slots are already used', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    setTestBuildingLevel(database, villageId, 'HEROS_MANSION', 10);

    database.exec({
      sql: 'UPDATE oasis SET village_id = null WHERE village_id = $village_id;',
      bind: { $village_id: villageId },
    });

    database.exec({
      sql: `
        UPDATE oasis
        SET village_id = $village_id
        WHERE tile_id = (SELECT tile_id FROM oasis LIMIT 1);
      `,
      bind: { $village_id: villageId },
    });

    expect(
      getCreationRules(
        database,
        createGameEventMock('troopMovementOasisOccupation', {
          villageId,
          targetTileId: getTileIdByCoordinates(database, { x: 1, y: 1 }),
          troops: [{ unitId: 'HERO', amount: 1, tileId: 1, sourceTileId: 1 }],
        }),
      ).validate(Date.now()),
    ).toContain('No free oasis occupation slots available');
  });

  test('troopMovementOasisOccupation - rejects the movement if target is not oasis', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    // Give some levels to hero's mansion so we don't get "No free oasis occupation slots available" error first
    setTestBuildingLevel(database, villageId, 'HEROS_MANSION', 10);

    database.exec({
      sql: 'DELETE FROM oasis WHERE tile_id = (SELECT id FROM tiles WHERE x = 2 AND y = 2)',
    });

    expect(
      getCreationRules(
        database,
        createGameEventMock('troopMovementOasisOccupation', {
          villageId,
          targetTileId: getTileIdByCoordinates(database, { x: 2, y: 2 }),
          troops: [{ unitId: 'HERO', amount: 1, tileId: 1, sourceTileId: 1 }],
        }),
      ).validate(Date.now()),
    ).toContain('Target must be an oasis');
  });

  test('troopMovementOasisOccupation - rejects the movement if already occupied by you', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
    const { targetTileId, x, y } = database.selectObject({
      sql: `
        SELECT t.id AS targetTileId, t.x, t.y
        FROM tiles t
        JOIN oasis o ON o.tile_id = t.id
        LIMIT 1
      `,
      schema: z.strictObject({
        targetTileId: tileIdSchema,
        x: z.number(),
        y: z.number(),
      }),
    })!;

    database.exec({
      sql: `
        UPDATE oasis
        SET
          village_id = $villageId
        WHERE
          tile_id = (SELECT id FROM tiles WHERE x = $x AND y = $y)
      `,
      bind: { $villageId: villageId, $x: x, $y: y },
    });

    expect(
      getCreationRules(
        database,
        createGameEventMock('troopMovementOasisOccupation', {
          villageId,
          targetTileId,
          troops: [{ unitId: 'HERO', amount: 1, tileId: 1, sourceTileId: 1 }],
        }),
      ).validate(Date.now()),
    ).toContain('Oasis is already occupied by you');
  });
});

describe('oasis occupation movement', () => {
  test('should occupy oasis and send troops back', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const originTileId = getVillageTileId(database, villageId);

    const targetTileId = database.selectValue({
      sql: 'SELECT tile_id FROM oasis WHERE village_id IS NULL LIMIT 1;',
      schema: z.number(),
    })!;

    const resolvesAt = Date.now();

    oasisOccupationMovementResolver.resolve(
      database,
      createGameEventMock('troopMovementOasisOccupation', {
        villageId,
        originTileId,
        targetTileId,
        startsAt: resolvesAt - 1000,
        duration: 1000,
        resolvesAt,
        troops: [
          {
            unitId: 'HERO',
            amount: 1,
            tileId: originTileId,
            sourceTileId: originTileId,
          },
        ],
      }),
      createEvents,
    );

    const occupyingVillageId = database.selectValue({
      sql: 'SELECT village_id FROM oasis WHERE tile_id = $tile_id;',
      bind: { $tile_id: targetTileId },
      schema: z.number().nullable(),
    });

    const returnEvent = database.selectObject({
      sql: `
        SELECT
          JSON_EXTRACT(meta, '$.originTileId') AS origin_tile_id,
          JSON_EXTRACT(meta, '$.targetTileId') AS target_tile_id,
          JSON_EXTRACT(meta, '$.originalMovementType') AS original_movement_type
        FROM
          events
        WHERE
          type = 'troopMovementReturn'
        LIMIT 1;
      `,
      schema: z.strictObject({
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
        original_movement_type: z.string(),
      }),
    })!;

    expect(occupyingVillageId).toBe(villageId);

    expect(returnEvent).toStrictEqual({
      origin_tile_id: targetTileId,
      target_tile_id: originTileId,
      original_movement_type: 'troopMovementOasisOccupation',
    });
  });
});
