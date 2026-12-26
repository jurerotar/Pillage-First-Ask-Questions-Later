import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  getTestVillage,
  prepareTestDatabase,
  prepareTestOasisWithAnimals,
  setTestBuildingLevel,
  setTestIdleTroops,
  setTestVillageResources,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { ANIMAL_CAGE_ITEM_ID } from '@pillage-first/game-assets/utils/hunters-lodge';
import {
  createTroopMovementAttackEventMock,
  createTroopMovementRaidEventMock,
  createTroopMovementReturnEventMock,
} from '@pillage-first/mocks/event';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { resourcesSchema } from '@pillage-first/types/models/resource';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { villageSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  getCreationRules,
  insertEventsWithSideEffects,
} from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { getVillageTileId } from '../../../../utils/village';
import {
  baseEventRowSchema,
  mapEventRowToTypedEvent,
} from '../../../../utils/zod/event-schemas';
import { resolveEvent } from '../../resolve-event';
import { offensiveMovementResolver } from '../troop-movement-offensive-resolver';
import { returnMovementResolver } from '../troop-movement-return-resolver';
import {
  getTileIdByCoordinates,
  getTroopWheatProductionEffectValue,
  setTroopWheatProductionEffectValue,
} from './troop-movement-helpers';

const getReturnEvent = (database: DbFacade) => {
  const returnEventRow = database.selectObject({
    sql: "SELECT id, type, starts_at, duration, (starts_at + duration) AS resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn' LIMIT 1;",
    schema: baseEventRowSchema,
  })!;

  return mapEventRowToTypedEvent(
    returnEventRow,
  ) as GameEvent<'troopMovementReturn'>;
};

const prepareEmptyTarget = (database: DbFacade) => {
  database.exec({
    sql: 'DELETE FROM villages WHERE tile_id = (SELECT id FROM tiles WHERE x = 2 AND y = 2)',
  });

  database.exec({
    sql: 'DELETE FROM oasis WHERE tile_id = (SELECT id FROM tiles WHERE x = 2 AND y = 2)',
  });
  return getTileIdByCoordinates(database, { x: 2, y: 2 });
};

const prepareOasisMovement = (database: DbFacade) => {
  const { id: villageId, tileId: originTileId } = getTestVillage(database);

  setTestIdleTroops(database, 'LEGIONNAIRE', 10, originTileId);

  const targetTileId = database.selectValue({
    sql: 'SELECT tile_id FROM oasis WHERE village_id IS NULL LIMIT 1',
    schema: z.number(),
  })!;
  return { villageId, originTileId, targetTileId };
};

describe('creation validation', () => {
  test('rejects an attack on an empty tile', async () => {
    using database = await prepareTestDatabase();

    const targetTileId = prepareEmptyTarget(database);

    expect(
      getCreationRules(
        database,
        createTroopMovementAttackEventMock({
          targetTileId,
        }),
      ).validate(Date.now()),
    ).toContain('Target must be a village or an oasis');
  });

  test('accepts an attack on a village', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId, tileId: originTileId } = getTestVillage(database);

    setTestIdleTroops(database, 'LEGIONNAIRE', 10, originTileId);

    const { tileId: targetTileId } = getTestVillage(database);

    expect(
      getCreationRules(
        database,
        createTroopMovementAttackEventMock({
          villageId,
          originTileId,
          targetTileId,
        }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('accepts an attack on an oasis', async () => {
    using database = await prepareTestDatabase();

    const movement = prepareOasisMovement(database);

    expect(
      getCreationRules(
        database,
        createTroopMovementAttackEventMock(movement),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });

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

describe('insert side effects', () => {
  test('creation rejects the first error before inserting or removing troops', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId, tileId } = getTestVillage(database);
    setTestIdleTroops(database, 'PHALANX', 10, tileId);

    expect(() =>
      createEvents<'troopMovementAttack'>(database, {
        type: 'troopMovementAttack',
        villageId,
        originTileId: tileId,
        targetTileId: 999_999,
        troops: { PHALANX: 2 },
      }),
    ).toThrow('Target tile does not exist');

    expect(
      database.selectValue({
        sql: "SELECT COUNT(*) FROM events WHERE type = 'troopMovementAttack' AND village_id = $village_id",
        bind: { $village_id: villageId },
        schema: z.number(),
      }),
    ).toBe(0);

    expect(
      database.selectValue({
        sql: `
        SELECT amount FROM troops
        WHERE unit_id = (SELECT id FROM unit_ids WHERE unit = 'PHALANX')
          AND tile_id = $tile_id AND source_tile_id = $tile_id
      `,
        bind: { $tile_id: tileId },
        schema: z.number(),
      }),
    ).toBe(10);
  });

  test('cannot send the same troops twice', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId, tileId: originTileId } = getTestVillage(database);
    const targetTileId = database.selectValue({
      sql: 'SELECT tile_id FROM oasis LIMIT 1',
      schema: z.number(),
    })!;

    setTestIdleTroops(database, 'PHALANX', 10, originTileId);

    const attack = () =>
      createEvents<'troopMovementAttack'>(database, {
        type: 'troopMovementAttack',
        villageId,
        originTileId,
        targetTileId,
        troops: { PHALANX: 10 },
      });

    attack();

    expect(attack).toThrow('Not enough troops available');

    expect(
      database.selectValue({
        sql: "SELECT COUNT(*) FROM events WHERE type = 'troopMovementAttack' AND village_id = $village_id",
        bind: { $village_id: villageId },
        schema: z.number(),
      }),
    ).toBe(1);
  });

  test('troopMovement - should remove troops for movements', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId, tileId: villageTileId } = getTestVillage(database);

    setTestIdleTroops(database, 'LEGIONNAIRE', 100, villageTileId);

    const event = createTroopMovementAttackEventMock({
      villageId,
      originTileId: villageTileId,
      troops: { LEGIONNAIRE: 40 },
    });

    insertEventsWithSideEffects(database, [event]);

    const amount = database.selectValue({
      sql: `
        SELECT
          amount
        FROM
          troops
        WHERE
          unit_id = (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE')
          AND tile_id = $tile_id
          AND source_tile_id = $tile_id
      `,
      bind: { $tile_id: villageTileId },
      schema: z.number(),
    });

    expect(amount).toBe(60);
  });
});

describe('event duration', () => {
  test('troopMovementAttack - should apply local speed effects by origin tile id', async () => {
    using database = await prepareTestDatabase();

    const village = getTestVillage(database);

    expect(village.id).not.toBe(village.tileId);

    const targetTileId = database.selectValue({
      sql: `
        SELECT id
        FROM tiles
        WHERE id != $origin_tile_id
        ORDER BY
          (x - (SELECT x FROM tiles WHERE id = $origin_tile_id)) *
          (x - (SELECT x FROM tiles WHERE id = $origin_tile_id)) +
          (y - (SELECT y FROM tiles WHERE id = $origin_tile_id)) *
          (y - (SELECT y FROM tiles WHERE id = $origin_tile_id))
        LIMIT 1;
      `,
      bind: { $origin_tile_id: village.tileId },
      schema: tileIdSchema,
    })!;

    const event = createTroopMovementAttackEventMock({
      villageId: village.id,
      originTileId: village.tileId,
      targetTileId,
      troops: { LEGIONNAIRE: 10 },
    });

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE effect_id IN (
          SELECT id
          FROM effect_ids
          WHERE effect IN ('unitSpeed', 'unitSpeedAfter20Fields')
        );
      `,
    });

    const durationWithoutBonus = getCreationRules(database, event).duration(
      Date.now(),
    );

    database.exec({
      sql: `
        INSERT INTO effects (
          effect_id,
          value,
          type_id,
          scope_id,
          source_id,
          tile_id,
          source_specifier
        )
        VALUES (
          (SELECT id FROM effect_ids WHERE effect = 'unitSpeed'),
          2,
          (SELECT id FROM effect_type_ids WHERE type = 'bonus'),
          (SELECT id FROM effect_scope_ids WHERE scope = 'village'),
          (SELECT id FROM effect_source_ids WHERE source = 'hero'),
          $tile_id,
          NULL
        );
      `,
      bind: { $tile_id: village.tileId },
    });

    expect(getCreationRules(database, event).duration(Date.now())).toBe(
      durationWithoutBonus / 2,
    );

    const returning = createTroopMovementReturnEventMock({
      villageId: village.id,
      originTileId: targetTileId,
      targetTileId: village.tileId,
      troops: event.troops,
      originalMovementType: 'troopMovementAttack',
    });

    expect(getCreationRules(database, returning).duration(Date.now())).toBe(
      durationWithoutBonus / 2,
    );
  });

  test('troopMovementAttack - should use current hero speed for hero movements', async () => {
    using database = await prepareTestDatabase();

    const village = getTestVillage(database);

    const targetTileId = database.selectValue({
      sql: `
        SELECT id
        FROM tiles
        WHERE id != $origin_tile_id
        ORDER BY
          (x - (SELECT x FROM tiles WHERE id = $origin_tile_id)) *
          (x - (SELECT x FROM tiles WHERE id = $origin_tile_id)) +
          (y - (SELECT y FROM tiles WHERE id = $origin_tile_id)) *
          (y - (SELECT y FROM tiles WHERE id = $origin_tile_id))
        LIMIT 1;
      `,
      bind: { $origin_tile_id: village.tileId },
      schema: tileIdSchema,
    })!;

    const event = createTroopMovementAttackEventMock({
      villageId: village.id,
      originTileId: village.tileId,
      targetTileId,
      troops: { HERO: 1 },
    });

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE effect_id IN (
          SELECT id
          FROM effect_ids
          WHERE effect IN ('unitSpeed', 'unitSpeedAfter20Fields')
        );
      `,
    });

    database.exec({
      sql: 'UPDATE heroes SET speed = 5 WHERE player_id = $player_id;',
      bind: { $player_id: PLAYER_ID },
    });

    const durationWithSpeedFive = getCreationRules(database, event).duration(
      Date.now(),
    );

    database.exec({
      sql: 'UPDATE heroes SET speed = 10 WHERE player_id = $player_id;',
      bind: { $player_id: PLAYER_ID },
    });

    expect(getCreationRules(database, event).duration(Date.now())).toBeCloseTo(
      durationWithSpeedFive / 2,
    );
  });
});

describe('attack movement', () => {
  test('should create a return event starting at the attack resolution time', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;

    const mockEvent = createTroopMovementAttackEventMock({
      id: 2,
      startsAt: 5000,
      duration: 500,
      villageId,
      originTileId: getVillageTileId(database, villageId),
      troops: { LEGIONNAIRE: 10 },
      targetTileId: getTileIdByCoordinates(database, { x: 0, y: 1 }),
    });

    offensiveMovementResolver.resolve(database, mockEvent, createEvents);

    const returnEvent = getReturnEvent(database);

    expect(returnEvent.startsAt).toBe(mockEvent.resolvesAt);

    expect(returnEvent.targetTileId).toBe(
      getVillageTileId(database, villageId),
    );
  });

  test('should loot target resources and carry loot home on return', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const originTileId = getVillageTileId(database, villageId);
    const target = database.selectObject({
      sql: 'SELECT id, tile_id FROM villages WHERE id != $village_id LIMIT 1;',
      bind: { $village_id: villageId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const resolvesAt = 5500;

    setTestVillageResources(
      database,
      target.tile_id,
      { wood: 100, clay: 100, iron: 100, wheat: 100 },
      resolvesAt,
    );

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE
          tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND effect_id = (SELECT id FROM effect_ids WHERE effect = 'crannyCapacity');
      `,
      bind: { $village_id: target.id },
    });

    const mockEvent = createTroopMovementAttackEventMock({
      id: 4,
      startsAt: 5000,
      duration: 500,
      villageId,
      originTileId,
      targetTileId: target.tile_id,
      troops: { LEGIONNAIRE: 10 },
    });

    offensiveMovementResolver.resolve(database, mockEvent, createEvents);

    const targetResources = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: target.tile_id },
      schema: resourcesSchema,
    })!;

    expect(targetResources).toStrictEqual({
      wood: 0,
      clay: 0,
      iron: 0,
      wheat: 0,
    });

    const returnEvent = getReturnEvent(database);

    expect(returnEvent.originalMovementType).toBe('troopMovementAttack');

    expect(returnEvent.troops).toStrictEqual(mockEvent.troops);

    expect(returnEvent.loot).toStrictEqual([100, 100, 100, 100]);

    setTestVillageResources(
      database,
      originTileId,
      { wood: 0, clay: 0, iron: 0, wheat: 0 },
      returnEvent.resolvesAt,
    );

    returnMovementResolver.resolve(database, returnEvent, createEvents);

    const originResources = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: originTileId },
      schema: resourcesSchema,
    })!;

    expect(originResources).toStrictEqual({
      wood: 100,
      clay: 100,
      iron: 100,
      wheat: 100,
    });
  });

  test('should subtract target village cranny capacity from total loot', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const originTileId = getVillageTileId(database, villageId);
    const target = database.selectObject({
      sql: 'SELECT id, tile_id FROM villages WHERE id != $village_id LIMIT 1;',
      bind: { $village_id: villageId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const resolvesAt = 5500;

    setTestVillageResources(
      database,
      target.tile_id,
      { wood: 100, clay: 100, iron: 100, wheat: 100 },
      resolvesAt,
    );

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE
          tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND effect_id = (SELECT id FROM effect_ids WHERE effect = 'crannyCapacity');
      `,
      bind: { $village_id: target.id },
    });

    database.exec({
      sql: `
        INSERT INTO effects (effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
        VALUES (
          (SELECT id FROM effect_ids WHERE effect = 'crannyCapacity'),
          100,
          (SELECT id FROM effect_type_ids WHERE type = 'base'),
          (SELECT id FROM effect_scope_ids WHERE scope = 'village'),
          (SELECT id FROM effect_source_ids WHERE source = 'building'),
          (SELECT tile_id FROM villages WHERE id = $village_id),
          19
        );
      `,
      bind: { $village_id: target.id },
    });

    const mockEvent = createTroopMovementAttackEventMock({
      id: 6,
      startsAt: 5000,
      duration: 500,
      villageId,
      originTileId,
      targetTileId: target.tile_id,
      troops: { LEGIONNAIRE: 10 },
    });

    offensiveMovementResolver.resolve(database, mockEvent, createEvents);

    const targetResources = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: target.tile_id },
      schema: resourcesSchema,
    })!;

    expect(targetResources).toStrictEqual({
      wood: 25,
      clay: 25,
      iron: 25,
      wheat: 25,
    });

    const returnEvent = getReturnEvent(database);

    expect(returnEvent.loot).toStrictEqual([75, 75, 75, 75]);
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

    offensiveMovementResolver.resolve(database, mockEvent, createEvents);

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

    offensiveMovementResolver.resolve(database, mockEvent, createEvents);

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

    offensiveMovementResolver.resolve(database, mockEvent, createEvents);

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

    offensiveMovementResolver.resolve(database, mockEvent, createEvents);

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

const resolveMission = (
  database: DbFacade,
  type: 'troopMovementAnimalCapture' | 'troopMovementScouting',
) => {
  const id = database.selectValue({
    sql: 'SELECT id FROM events WHERE type = $type',
    bind: { $type: type },
    schema: z.number(),
  })!;

  expect(id).toBeDefined();

  resolveEvent(database, id, null);

  const ret = getReturnEvent(database);

  expect(ret.originalMovementType).toBe(type);
  expect(ret.loot).toBeUndefined();

  return ret;
};

test('scouts return without loot', async () => {
  using database = await prepareTestDatabase();

  const route = prepareOasisMovement(database);

  setTestIdleTroops(database, 'ROMAN_SCOUT', 1, route.originTileId);

  const type = 'troopMovementScouting';

  createEvents<typeof type>(database, {
    ...route,
    type,
    troops: { ROMAN_SCOUT: 1 },
    scoutingTarget: 'resources',
  });

  expect(resolveMission(database, type).troops).toEqual({
    ROMAN_SCOUT: 1,
  });
});

test('scouts return without a report if the village disappears before arrival', async () => {
  using database = await prepareTestDatabase();

  const { id: villageId, tileId: originTileId } = getTestVillage(database);
  const target = createTestVillage(database, 'Vanishing village');

  setTestIdleTroops(database, 'ROMAN_SCOUT', 3, originTileId);

  createEvents<'troopMovementScouting'>(database, {
    type: 'troopMovementScouting',
    villageId,
    originTileId,
    targetTileId: target.tileId,
    troops: { ROMAN_SCOUT: 3 },
    scoutingTarget: 'resources',
  });

  database.exec({
    sql: 'DELETE FROM villages WHERE id = $id',
    bind: { $id: target.id },
  });

  const returning = resolveMission(database, 'troopMovementScouting');

  expect(returning.troops).toEqual({ ROMAN_SCOUT: 3 });
  expect(returning.targetTileId).toBe(originTileId);

  const reports = database.selectValue({
    sql: 'SELECT COUNT(*) FROM scouting_reports',
    schema: z.number(),
  });

  expect(reports).toBe(0);
});

test('scouting an occupied oasis notifies its village without applying its wall', async () => {
  using database = await prepareTestDatabase();

  const route = prepareOasisMovement(database);
  const owner = createTestVillage(database, 'Oasis owner');

  setTestBuildingLevel(database, owner.id, 'ROMAN_WALL', 20, 40);
  setTestIdleTroops(database, 'ROMAN_SCOUT', 10, route.originTileId);

  database.exec({
    sql: 'UPDATE oasis SET village_id = $village WHERE tile_id = $tile',
    bind: { $village: owner.id, $tile: route.targetTileId },
  });

  database.exec({
    sql: `
      INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
      SELECT $tile, $source, id, 10 FROM unit_ids WHERE unit = 'ROMAN_SCOUT'
    `,
    bind: { $tile: route.targetTileId, $source: owner.tileId },
  });

  createEvents<'troopMovementScouting'>(database, {
    ...route,
    type: 'troopMovementScouting',
    troops: { ROMAN_SCOUT: 10 },
    scoutingTarget: 'defensiveStructures',
  });

  const returning = resolveMission(database, 'troopMovementScouting');

  expect(returning.troops).toEqual({ ROMAN_SCOUT: 6 });

  const recipient = database.selectValue({
    sql: `
      SELECT r.village_id FROM reports r
      JOIN scouting_reports s ON s.report_id = r.id
      WHERE s.perspective = 'defender'
    `,
    schema: z.number(),
  });

  expect(recipient).toBe(owner.id);
});

const scoutDefendedVillage = (database: DbFacade, defenders: number) => {
  const { id: villageId, tileId: originTileId } = getTestVillage(database);
  const target = createTestVillage(database, 'Scout target', {
    resourceSite: { updatedAt: Date.now() },
  });

  setTestIdleTroops(database, 'ROMAN_SCOUT', 10, originTileId);
  setTestIdleTroops(database, 'ROMAN_SCOUT', defenders, target.tileId);

  createEvents<'troopMovementScouting'>(database, {
    type: 'troopMovementScouting',
    villageId,
    originTileId,
    targetTileId: target.tileId,
    troops: { ROMAN_SCOUT: 10 },
    scoutingTarget: 'resources',
  });

  const id = database.selectValue({
    sql: "SELECT id FROM events WHERE type = 'troopMovementScouting'",
    schema: z.number(),
  })!;

  resolveEvent(database, id, null);

  return database.selectObjects({
    sql: `SELECT perspective, successful, amount_after
          FROM scouting_reports s
          JOIN scouting_report_attacker_units a ON a.scouting_report_id = s.id
          ORDER BY perspective`,
    schema: z.object({
      perspective: z.string(),
      successful: z.number(),
      amount_after: z.number(),
    }),
  });
};

test('partial scout losses notify both sides and only survivors return', async () => {
  using database = await prepareTestDatabase();

  const { id } = getTestVillage(database);

  setTroopWheatProductionEffectValue(database, id, 20);

  const reports = scoutDefendedVillage(database, 10);

  expect(reports).toEqual([
    { perspective: 'attacker', successful: 1, amount_after: 6 },
    { perspective: 'defender', successful: 1, amount_after: 6 },
  ]);

  expect(getReturnEvent(database).troops).toEqual({ ROMAN_SCOUT: 6 });
  expect(getTroopWheatProductionEffectValue(database, id)).toBe(12);
});

test('intercepting all scouts leaves only a defender report and no return', async () => {
  using database = await prepareTestDatabase();

  const reports = scoutDefendedVillage(database, 20);

  expect(reports).toEqual([
    { perspective: 'defender', successful: 0, amount_after: 0 },
  ]);

  const returns = database.selectValue({
    sql: "SELECT COUNT(*) FROM events WHERE type = 'troopMovementReturn'",
    schema: z.number(),
  });

  expect(returns).toBe(0);
});

test('the hero returns with animals and consumes only the cages used', async () => {
  using database = await prepareTestDatabase();

  const { id: villageId, tileId: originTileId } = getTestVillage(database);
  const targetTileId = prepareTestOasisWithAnimals(database, 'RAT', 2);
  const route = { villageId, originTileId, targetTileId };

  setTestIdleTroops(database, 'HERO', 1, originTileId);

  database.exec({
    sql: `
      INSERT OR REPLACE INTO hero_equipped_items (hero_id, slot, item_id, amount)
      SELECT id, 'consumable', $item, 3 FROM heroes WHERE player_id = $player
    `,
    bind: { $item: ANIMAL_CAGE_ITEM_ID, $player: PLAYER_ID },
  });

  const type = 'troopMovementAnimalCapture';

  createEvents<typeof type>(database, { ...route, type, troops: { HERO: 1 } });

  expect(resolveMission(database, type).troops).toEqual({
    HERO: 1,
    RAT: 2,
  });

  expect(
    database.selectValue({
      sql: 'SELECT amount FROM hero_equipped_items WHERE item_id = $item',
      bind: { $item: ANIMAL_CAGE_ITEM_ID },
      schema: z.number(),
    }),
  ).toBe(1);
});

test('rejects mixed scouting parties and animal capture without a hero', async () => {
  using database = await prepareTestDatabase();

  const route = prepareOasisMovement(database);

  expect(() =>
    createEvents<'troopMovementScouting'>(database, {
      ...route,
      type: 'troopMovementScouting',
      scoutingTarget: 'resources',
      troops: { ROMAN_SCOUT: 1, LEGIONNAIRE: 1 },
    }),
  ).toThrow('Only scouts can scout');

  expect(() =>
    createEvents<'troopMovementAnimalCapture'>(database, {
      ...route,
      type: 'troopMovementAnimalCapture',
      troops: { LEGIONNAIRE: 1 },
    }),
  ).toThrow('Only the hero can capture animals');
});
