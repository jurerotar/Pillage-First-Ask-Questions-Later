import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
  setTestIdleTroops,
  setTestVillageResources,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import {
  createTroopMovementAttackEventMock,
  createTroopMovementReturnEventMock,
} from '@pillage-first/mocks/event';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { resourcesSchema } from '@pillage-first/types/models/resource';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { villageSchema } from '@pillage-first/types/models/village';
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
import { attackMovementResolver } from '../troop-movement-attack-resolver';
import { returnMovementResolver } from '../troop-movement-return-resolver';
import { getTileIdByCoordinates } from './troop-movement-helpers';

describe('creation validation', () => {
  test('troopMovementAttack - rejects the movement if target is not village or oasis', async () => {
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
        createTroopMovementAttackEventMock({
          targetTileId: getTileIdByCoordinates(database, { x: 2, y: 2 }),
        }),
      ).validate(Date.now()),
    ).toContain('Target must be a village or an oasis');
  });

  test('troopMovementAttack - accepts the movement if target is village', async () => {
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

  test('troopMovementAttack - accepts the movement if target is oasis', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId, tileId: originTileId } = getTestVillage(database);

    setTestIdleTroops(database, 'LEGIONNAIRE', 10, originTileId);

    const targetTileId = database.selectValue({
      sql: 'SELECT tile_id FROM oasis LIMIT 1',
      schema: z.number(),
    })!;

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

    attackMovementResolver.resolve(database, mockEvent, createEvents);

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

    attackMovementResolver.resolve(database, mockEvent, createEvents);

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

    const returnEventRow = database.selectObject({
      sql: "SELECT id, type, starts_at, duration, (starts_at + duration) AS resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn' LIMIT 1;",
      schema: baseEventRowSchema,
    })!;

    const returnEvent = mapEventRowToTypedEvent(
      returnEventRow,
    ) as GameEvent<'troopMovementReturn'>;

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

    attackMovementResolver.resolve(database, mockEvent, createEvents);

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

    const returnEventRow = database.selectObject({
      sql: "SELECT id, type, starts_at, duration, (starts_at + duration) AS resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn' LIMIT 1;",
      schema: baseEventRowSchema,
    })!;

    const returnEvent = mapEventRowToTypedEvent(
      returnEventRow,
    ) as GameEvent<'troopMovementReturn'>;

    expect(returnEvent.loot).toStrictEqual([75, 75, 75, 75]);
  });
});
