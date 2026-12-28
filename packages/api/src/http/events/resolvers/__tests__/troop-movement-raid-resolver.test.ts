import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  getTestVillage,
  prepareTestDatabase,
  setTestIdleTroops,
  setTestVillageResources,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { createTroopMovementRaidEventMock } from '@pillage-first/mocks/event';
import { resourcesSchema } from '@pillage-first/types/models/resource';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { getVillageTileId } from '../../../../utils/village';
import { raidMovementResolver } from '../troop-movement-raid-resolver';
import { returnMovementResolver } from '../troop-movement-return-resolver';
import {
  clearDefenders,
  getReturnEvent,
  getTileIdByCoordinates,
  getTroopWheatProductionEffectValue,
  prepareEmptyTarget,
  prepareOasisMovement,
  prepareSiegeMovement,
  prepareTrapper,
} from './troop-movement-helpers';

describe('creation validation', () => {
  test('rejects a raid on an empty tile', async () => {
    using database = await prepareTestDatabase();

    const targetTileId = prepareEmptyTarget(database);

    expect(
      getCreationRules(
        database,
        createTroopMovementRaidEventMock({
          targetTileId,
        }),
      ).validate(Date.now()),
    ).toContain('Target must be a village or an oasis');
  });

  test('accepts a raid on an oasis', async () => {
    using database = await prepareTestDatabase();

    const movement = prepareOasisMovement(database);

    expect(
      getCreationRules(
        database,
        createTroopMovementRaidEventMock(movement),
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
      troops: { LEGIONNAIRE: 5 },
      targetTileId: getTileIdByCoordinates(database, { x: 0, y: 1 }),
    });

    clearDefenders(database, mockEvent.targetTileId);
    raidMovementResolver.resolve(database, mockEvent, createEvents);

    const returnEvent = getReturnEvent(database);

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
      troops: { LEGIONNAIRE: 4 },
    });

    clearDefenders(database, mockEvent.targetTileId);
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

    const returnEvent = getReturnEvent(database);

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
      troops: { LEGIONNAIRE: 1 },
    });

    clearDefenders(database, mockEvent.targetTileId);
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

    const returnEvent = getReturnEvent(database);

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
      troops: { LEGIONNAIRE: 1 },
    });

    clearDefenders(database, mockEvent.targetTileId);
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

    const returnEvent = getReturnEvent(database);

    expect(returnEvent.loot).toStrictEqual([13, 13, 12, 12]);
  });
});

test('raid losses reduce both armies and limit loot to surviving troops', async () => {
  using database = await prepareTestDatabase();
  const { id: villageId, tileId: originTileId } = getTestVillage(database);

  const target = createTestVillage(database, 'Defended', {
    resourceSite: { updatedAt: 5500 },
  });
  setTestIdleTroops(database, 'PHALANX', 10, target.tileId);
  setTestVillageResources(
    database,
    target.tileId,
    { wood: 1000, clay: 0, iron: 0, wheat: 0 },
    5500,
  );

  raidMovementResolver.resolve(
    database,
    createTroopMovementRaidEventMock({
      startsAt: 5000,
      duration: 500,
      villageId,
      originTileId,
      targetTileId: target.tileId,
      troops: { LEGIONNAIRE: 10 },
    }),
    createEvents,
  );

  const returning = getReturnEvent(database);
  const survivors = returning.troops.LEGIONNAIRE!;

  expect(survivors).toBeGreaterThan(0);

  expect(survivors).toBeLessThan(10);

  expect(returning.loot).toEqual([survivors * 50, 0, 0, 0]);

  const remaining = database.selectValue({
    sql: "SELECT amount FROM troops WHERE tile_id=$tile AND unit_id=(SELECT id FROM unit_ids WHERE unit='PHALANX')",
    bind: { $tile: target.tileId },
    schema: z.number(),
  });

  expect(remaining).toBeGreaterThan(0);

  expect(remaining).toBeLessThan(10);
});

test('raid leaves the wall and targeted warehouse intact', async () => {
  using database = await prepareTestDatabase();

  const { args, target } = prepareSiegeMovement(database);

  raidMovementResolver.resolve(
    database,
    createTroopMovementRaidEventMock(args),
    createEvents,
  );

  expect(
    database.selectValue({
      sql: 'SELECT level FROM building_fields WHERE village_id=$id AND field_id=40',
      bind: { $id: target.id },
      schema: z.number(),
    }),
  ).toBe(3);

  expect(
    database.selectValue({
      sql: 'SELECT count(*) FROM building_fields WHERE village_id=$id AND field_id=23 AND level>0',
      bind: { $id: target.id },
      schema: z.number(),
    }),
  ).toBe(1);
});

test('occupied cages cannot capture again and raids never free earlier prisoners', async () => {
  using database = await prepareTestDatabase();

  const home = getTestVillage(database);
  const targetTileId = prepareTrapper(database);
  const upkeep = getTroopWheatProductionEffectValue(database, home.id);

  for (const { startsAt, troops } of [
    { startsAt: 5004, troops: { LEGIONNAIRE: 1, PRAETORIAN: 3 } },
    { startsAt: 5100, troops: { LEGIONNAIRE: 100 } },
  ]) {
    raidMovementResolver.resolve(
      database,
      createTroopMovementRaidEventMock({
        villageId: home.id,
        originTileId: home.tileId,
        targetTileId,
        startsAt,
        duration: 500,
        troops,
      }),
      createEvents,
    );
  }

  expect(getReturnEvent(database).troops).toEqual({ LEGIONNAIRE: 100 });

  expect(getTroopWheatProductionEffectValue(database, home.id)).toBe(upkeep);

  expect(
    database.selectValues({
      sql: `
        SELECT unit_ids.unit
        FROM trapper_cages
        JOIN unit_ids ON unit_ids.id = trapper_cages.unit_id
        WHERE source_village_id = $home
        ORDER BY trapper_cages.id
      `,
      bind: { $home: home.id },
      schema: z.string(),
    }),
  ).toEqual(['LEGIONNAIRE', 'PRAETORIAN', 'PRAETORIAN', 'PRAETORIAN']);
});

test('chiefs on a raid return without reducing loyalty', async () => {
  using database = await prepareTestDatabase();

  const home = getTestVillage(database);
  const playerId = database.selectValue({
    sql: 'SELECT player_id FROM villages WHERE player_id<>$player LIMIT 1',
    bind: { $player: PLAYER_ID },
    schema: z.number(),
  })!;

  const target = createTestVillage(database, 'Raid target', {
    playerId,
    resourceSite: { updatedAt: 5000 },
  });

  database.exec({
    sql: 'UPDATE culture_points SET culture_points=1000000 WHERE player_id=$player',
    bind: { $player: PLAYER_ID },
  });

  raidMovementResolver.resolve(
    database,
    createTroopMovementRaidEventMock({
      villageId: home.id,
      originTileId: home.tileId,
      targetTileId: target.tileId,
      startsAt: 5000,
      duration: 500,
      troops: { LEGIONNAIRE: 100, ROMAN_CHIEF: 5 },
    }),
    createEvents,
  );

  expect(getReturnEvent(database).troops.ROMAN_CHIEF).toBe(5);

  expect(
    database.selectValue({
      sql: 'SELECT count(*) FROM loyalties WHERE tile_id=$tile',
      bind: { $tile: target.tileId },
      schema: z.number(),
    }),
  ).toBe(0);

  expect(
    database.selectValue({
      sql: 'SELECT count(*) FROM battle_report_conquests',
      schema: z.number(),
    }),
  ).toBe(0);
});
