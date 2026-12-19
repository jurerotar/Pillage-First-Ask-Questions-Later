import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  prepareTestDatabase,
  setTestVillageResources,
} from '@pillage-first/api/testing';
import { createTroopMovementRaidEventMock } from '@pillage-first/mocks/event';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { resourcesSchema } from '@pillage-first/types/models/resource';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { getVillageTileId } from '../../../../utils/village';
import {
  baseEventRowSchema,
  mapEventRowToTypedEvent,
} from '../../../../utils/zod/event-schemas';
import { raidMovementResolver } from '../troop-movement-raid-resolver';
import { returnMovementResolver } from '../troop-movement-return-resolver';
import { getTileIdByCoordinates } from './troop-movement-helpers';

describe('creation validation', () => {
  test('troopMovementRaid - rejects the movement if target is not village or oasis', async () => {
    using database = await prepareTestDatabase();

    database.exec({
      sql: 'DELETE FROM villages WHERE tile_id = (SELECT id FROM tiles WHERE x = 2 AND y = 2)',
    });

    database.exec({
      sql: 'DELETE FROM oasis WHERE tile_id = (SELECT id FROM tiles WHERE x = 2 AND y = 2)',
    });

    expect(
      getCreationRules(
        database,
        createTroopMovementRaidEventMock({
          targetTileId: getTileIdByCoordinates(database, { x: 2, y: 2 }),
        }),
      ).validate(Date.now()),
    ).toContain('Target must be a village or an oasis');
  });

  test('troopMovementRaid - accepts the movement if target is oasis', async () => {
    using database = await prepareTestDatabase();

    const targetTileId = database.selectValue({
      sql: 'SELECT tile_id FROM oasis LIMIT 1',
      schema: z.number(),
    })!;

    expect(
      getCreationRules(
        database,
        createTroopMovementRaidEventMock({ targetTileId }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });
});

describe('raid movement', () => {
  test('should create a return event starting at the raid resolution time', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;

    const mockEvent = createTroopMovementRaidEventMock({
      id: 3,
      startsAt: 10_000,
      duration: 200,
      villageId,
      originTileId: getVillageTileId(database, villageId),
      troops: [
        { unitId: 'LEGIONNAIRE', amount: 5, tileId: 1, sourceTileId: 1 },
      ],
      targetTileId: getTileIdByCoordinates(database, { x: 0, y: 1 }),
    });

    raidMovementResolver.resolve(database, mockEvent, createEvents);

    const returnEventRow = database.selectObject({
      sql: "SELECT id, type, starts_at, duration, (starts_at + duration) AS resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn' LIMIT 1;",
      schema: baseEventRowSchema,
    })!;

    const returnEvent = mapEventRowToTypedEvent(
      returnEventRow,
    ) as GameEvent<'troopMovementReturn'>;

    expect(returnEvent.startsAt).toBe(mockEvent.resolvesAt);

    expect(returnEvent.targetTileId).toBe(
      getVillageTileId(database, villageId),
    );

    expect(returnEvent.originalMovementType).toBe('troopMovementRaid');
  });

  test('should loot an oasis resource site and carry loot home on return', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const originTileId = getVillageTileId(database, villageId);
    const targetOasisTileId = database.selectValue({
      sql: `
        SELECT DISTINCT o.tile_id
        FROM oasis o
        JOIN resource_sites rs ON rs.tile_id = o.tile_id
        WHERE o.village_id IS NULL
        LIMIT 1;
      `,
      schema: z.number(),
    })!;

    const resolvesAt = 7500;

    setTestVillageResources(
      database,
      targetOasisTileId,
      { wood: 80, clay: 20, iron: 0, wheat: 300 },
      resolvesAt,
    );

    const mockEvent = createTroopMovementRaidEventMock({
      id: 5,
      startsAt: 7000,
      duration: 500,
      villageId,
      originTileId,
      targetTileId: targetOasisTileId,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: 4,
          tileId: originTileId,
          sourceTileId: originTileId,
        },
      ],
    });

    raidMovementResolver.resolve(database, mockEvent, createEvents);

    const targetResources = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: targetOasisTileId },
      schema: resourcesSchema,
    })!;

    expect(targetResources).toStrictEqual({
      wood: 0,
      clay: 0,
      iron: 0,
      wheat: 200,
    });

    const returnEventRow = database.selectObject({
      sql: "SELECT id, type, starts_at, duration, (starts_at + duration) AS resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn' LIMIT 1;",
      schema: baseEventRowSchema,
    })!;

    const returnEvent = mapEventRowToTypedEvent(
      returnEventRow,
    ) as GameEvent<'troopMovementReturn'>;

    expect(returnEvent.loot).toStrictEqual([80, 20, 0, 100]);

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE
          (
            tile_id = $tile_id
            OR scope_id IN (SELECT id FROM effect_scope_ids WHERE scope IN ('kingdom', 'server'))
          )
          AND effect_id IN (
            SELECT id
            FROM effect_ids
            WHERE effect IN (
              'warehouseCapacity',
              'granaryCapacity',
              'woodProduction',
              'clayProduction',
              'ironProduction',
              'wheatProduction'
            )
          );
      `,
      bind: { $tile_id: originTileId },
    });

    database.exec({
      sql: `
        INSERT INTO effects (effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
        SELECT
          ei.id,
          CASE
            WHEN ei.effect IN ('warehouseCapacity', 'granaryCapacity') THEN 1000
            ELSE 20
            END,
          (SELECT id FROM effect_type_ids WHERE type = 'base'),
          (SELECT id FROM effect_scope_ids WHERE scope = 'village'),
          (SELECT id FROM effect_source_ids WHERE source = 'building'),
          $tile_id,
          0
        FROM effect_ids ei
        WHERE ei.effect IN (
          'warehouseCapacity',
          'granaryCapacity',
          'woodProduction',
          'clayProduction',
          'ironProduction',
          'wheatProduction'
        );
      `,
      bind: { $tile_id: originTileId },
    });

    setTestVillageResources(
      database,
      originTileId,
      { wood: 930, clay: 950, iron: 990, wheat: 850 },
      returnEvent.resolvesAt - 3_600_000,
    );

    returnMovementResolver.resolve(database, returnEvent, createEvents);

    const originResources = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: originTileId },
      schema: resourcesSchema,
    })!;

    expect(originResources).toStrictEqual({
      wood: 1000,
      clay: 990,
      iron: 1000,
      wheat: 970,
    });
  });

  test('should calculate latest oasis resources from production and storage effects before looting', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const originTileId = getVillageTileId(database, villageId);
    const targetOasisTileId = database.selectValue({
      sql: `
        SELECT DISTINCT o.tile_id
        FROM oasis o
        JOIN resource_sites rs ON rs.tile_id = o.tile_id
        WHERE o.village_id IS NULL
        LIMIT 1;
      `,
      schema: z.number(),
    })!;

    const resolvesAt = 7500;

    setTestVillageResources(
      database,
      targetOasisTileId,
      { wood: 0, clay: 0, iron: 0, wheat: 0 },
      resolvesAt - 3_600_000,
    );

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE
          source_id = (SELECT id FROM effect_source_ids WHERE source = 'oasis')
          AND tile_id = $tile_id
          AND source_specifier = $tile_id;
      `,
      bind: { $tile_id: targetOasisTileId },
    });

    database.exec({
      sql: `
        INSERT INTO effects (effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
        SELECT
          ei.id,
          CASE
            WHEN ei.effect IN ('warehouseCapacity', 'granaryCapacity') THEN 1000
            ELSE 40
            END,
          (SELECT id FROM effect_type_ids WHERE type = 'base'),
          (SELECT id FROM effect_scope_ids WHERE scope = 'village'),
          (SELECT id FROM effect_source_ids WHERE source = 'oasis'),
          $tile_id,
          $tile_id
        FROM effect_ids ei
        WHERE ei.effect IN (
          'warehouseCapacity',
          'granaryCapacity',
          'woodProduction',
          'clayProduction',
          'ironProduction',
          'wheatProduction'
        );
      `,
      bind: { $tile_id: targetOasisTileId },
    });

    const mockEvent = createTroopMovementRaidEventMock({
      id: 7,
      startsAt: 7000,
      duration: 500,
      villageId,
      originTileId,
      targetTileId: targetOasisTileId,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: 1,
          tileId: originTileId,
          sourceTileId: originTileId,
        },
      ],
    });

    raidMovementResolver.resolve(database, mockEvent, createEvents);

    const targetResources = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: targetOasisTileId },
      schema: resourcesSchema,
    })!;

    expect(targetResources).toStrictEqual({
      wood: 27,
      clay: 27,
      iron: 28,
      wheat: 28,
    });

    const returnEventRow = database.selectObject({
      sql: "SELECT id, type, starts_at, duration, (starts_at + duration) AS resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn' LIMIT 1;",
      schema: baseEventRowSchema,
    })!;

    const returnEvent = mapEventRowToTypedEvent(
      returnEventRow,
    ) as GameEvent<'troopMovementReturn'>;

    expect(returnEvent.loot).toStrictEqual([13, 13, 12, 12]);
  });

  test('should cap latest oasis resources at the 2000 storage limit before looting', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const originTileId = getVillageTileId(database, villageId);
    const targetOasisTileId = database.selectValue({
      sql: `
        SELECT DISTINCT o.tile_id
        FROM oasis o
        JOIN resource_sites rs ON rs.tile_id = o.tile_id
        WHERE o.village_id IS NULL
        LIMIT 1;
      `,
      schema: z.number(),
    })!;

    const resolvesAt = 7500;

    setTestVillageResources(
      database,
      targetOasisTileId,
      { wood: 1990, clay: 1990, iron: 1990, wheat: 1990 },
      resolvesAt - 3_600_000,
    );

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE
          (
            tile_id = $tile_id
            OR scope_id IN (SELECT id FROM effect_scope_ids WHERE scope IN ('kingdom', 'server'))
          )
          AND effect_id IN (
            SELECT id
            FROM effect_ids
            WHERE effect IN (
              'warehouseCapacity',
              'granaryCapacity',
              'woodProduction',
              'clayProduction',
              'ironProduction',
              'wheatProduction'
            )
          );
      `,
      bind: { $tile_id: targetOasisTileId },
    });

    database.exec({
      sql: `
        INSERT INTO effects (effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
        SELECT
          ei.id,
          CASE
            WHEN ei.effect IN ('warehouseCapacity', 'granaryCapacity') THEN 2000
            ELSE 40
            END,
          (SELECT id FROM effect_type_ids WHERE type = 'base'),
          (SELECT id FROM effect_scope_ids WHERE scope = 'village'),
          (SELECT id FROM effect_source_ids WHERE source = 'oasis'),
          $tile_id,
          $tile_id
        FROM effect_ids ei
        WHERE ei.effect IN (
          'warehouseCapacity',
          'granaryCapacity',
          'woodProduction',
          'clayProduction',
          'ironProduction',
          'wheatProduction'
        );
      `,
      bind: { $tile_id: targetOasisTileId },
    });

    const mockEvent = createTroopMovementRaidEventMock({
      id: 8,
      startsAt: 7000,
      duration: 500,
      villageId,
      originTileId,
      targetTileId: targetOasisTileId,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: 1,
          tileId: originTileId,
          sourceTileId: originTileId,
        },
      ],
    });

    raidMovementResolver.resolve(database, mockEvent, createEvents);

    const targetResources = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: targetOasisTileId },
      schema: resourcesSchema,
    })!;

    expect(targetResources).toStrictEqual({
      wood: 1987,
      clay: 1987,
      iron: 1988,
      wheat: 1988,
    });

    const returnEventRow = database.selectObject({
      sql: "SELECT id, type, starts_at, duration, (starts_at + duration) AS resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn' LIMIT 1;",
      schema: baseEventRowSchema,
    })!;

    const returnEvent = mapEventRowToTypedEvent(
      returnEventRow,
    ) as GameEvent<'troopMovementReturn'>;

    expect(returnEvent.loot).toStrictEqual([13, 13, 12, 12]);
  });
});
