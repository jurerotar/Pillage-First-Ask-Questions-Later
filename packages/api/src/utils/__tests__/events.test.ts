import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
} from '@pillage-first/api/testing';
import {
  createBuildingLevelChangeEventMock,
  createGatherersHutGatheringTripEventMock,
  createResourceTransferEventMock,
  createTroopMovementAttackEventMock,
  createTroopMovementFindNewVillageEventMock,
  createTroopMovementRaidEventMock,
} from '@pillage-first/mocks/event';
import { createEventDtoSchema } from '@pillage-first/types/dtos/event';
import { resourcesSchema } from '@pillage-first/types/models/resource';
import type { Unit } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import { setDeveloperSetting } from '../../cache/developer-settings-cache';
import {
  getCreationRules,
  insertEventsWithSideEffects,
} from '../../testing/event-resolver-helpers';
import { createEvents } from '../create-event';

describe('createEventDtoSchema', () => {
  test('merchant creation rejects arrival overrides', () => {
    const { id, resolvesAt, ...body } = createResourceTransferEventMock({
      villageId: 1,
    });
    const args = { ...body, onArrival: 'disband' };
    expect(createEventDtoSchema.safeParse(body).success).toBe(true);
    expect(createEventDtoSchema.safeParse(args).success).toBe(false);
  });

  test('founding and gathering mocks provide valid troop selections', () => {
    const founding = createTroopMovementFindNewVillageEventMock();
    const gathering = createGatherersHutGatheringTripEventMock();

    const foundingResult = createEventDtoSchema.safeParse({
      type: founding.type,
      villageId: founding.villageId,
      originTileId: founding.originTileId,
      targetTileId: founding.targetTileId,
      troops: founding.troops,
    });
    const gatheringResult = createEventDtoSchema.safeParse({
      type: gathering.type,
      villageId: gathering.villageId,
      troops: gathering.troops,
    });

    expect(foundingResult.success).toBe(true);
    expect(gatheringResult.success).toBe(true);
  });

  test('movement troops only accept unit IDs and amounts', () => {
    const troop = { unitId: 'LEGIONNAIRE', amount: 5 };
    const movement = {
      type: 'troopMovementReinforcements',
      villageId: 1,
      originTileId: 1,
      targetTileId: 3,
      troops: { LEGIONNAIRE: 5 },
    };

    expect(createEventDtoSchema.safeParse(movement).success).toBe(true);
    const legacy = createEventDtoSchema.safeParse({
      ...movement,
      troops: [{ ...troop, tileId: 1, sourceTileId: 1 }],
    });

    expect(legacy.success).toBe(false);
  });

  test('validates compact gathering parties', () => {
    const parse = (troops: unknown) =>
      createEventDtoSchema.safeParse({
        type: 'gatherersHutGatheringTrip',
        villageId: 1,
        troops,
      });

    expect(parse({ PHALANX: 2, SWORDSMAN: 1 }).success).toBe(true);
    expect(parse({}).success).toBe(false);
    expect(parse({ UNKNOWN: 1 }).success).toBe(false);
    expect(parse({ PHALANX: 0 }).success).toBe(false);
    expect(parse({ PHALANX: 1.5 }).success).toBe(false);
    expect(parse([{ unitId: 'PHALANX', amount: 2 }]).success).toBe(false);
  });

  test('rejects unit improvement levels above 20', () => {
    const result = createEventDtoSchema.safeParse({
      type: 'unitImprovement',
      villageId: 1,
      unitId: 'PHALANX',
      level: 21,
    });

    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({ path: ['level'], code: 'too_big' }),
    );
  });
});

describe('insert side effects', () => {
  test('troopMovement - should remove troops for multiple movements', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
    const villageTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE id = $village_id',
      bind: { $village_id: villageId },
      schema: villageSchema.shape.tileId,
    })!;

    // Seed some troops
    database.exec({
      sql: `
        DELETE FROM troops
        WHERE
          unit_id = (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE')
          AND tile_id = $tile_id
      `,
      bind: { $tile_id: villageTileId },
    });

    database.exec({
      sql: `
        INSERT INTO troops (unit_id, amount, tile_id, source_tile_id)
        VALUES
          ((SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'), 100, $tile_id, $tile_id)
      `,
      bind: { $tile_id: villageTileId },
    });

    database.exec({
      sql: `
        DELETE FROM troops
        WHERE
          unit_id = (SELECT id FROM unit_ids WHERE unit = 'PRAETORIAN')
          AND tile_id = $tile_id
      `,
      bind: { $tile_id: villageTileId },
    });

    database.exec({
      sql: `
        INSERT INTO troops (unit_id, amount, tile_id, source_tile_id)
        VALUES
          ((SELECT id FROM unit_ids WHERE unit = 'PRAETORIAN'), 100, $tile_id, $tile_id)
      `,
      bind: { $tile_id: villageTileId },
    });

    const events = [
      createTroopMovementAttackEventMock({
        villageId,
        originTileId: villageTileId,
        troops: { LEGIONNAIRE: 40 },
      }),
      createTroopMovementRaidEventMock({
        villageId,
        originTileId: villageTileId,
        troops: { PRAETORIAN: 60 },
      }),
    ];

    insertEventsWithSideEffects(database, events);

    const getAmount = (unit: Unit['id']) =>
      database.selectValue({
        sql: `
          SELECT
            amount
          FROM
            troops
          WHERE
            unit_id = (SELECT id FROM unit_ids WHERE unit = $unit)
            AND tile_id = $tile_id
        `,
        bind: { $unit: unit, $tile_id: villageTileId },
        schema: z.number(),
      });

    expect(getAmount('LEGIONNAIRE')).toBe(60);

    expect(getAmount('PRAETORIAN')).toBe(40);
  });
});

describe('createEvents', () => {
  test.each(['wood', 'clay', 'iron', 'wheat'] as const)(
    'rejects insufficient %s before changing resources or inserting an event',
    async (resource) => {
      using database = await prepareTestDatabase();

      const { id: villageId, tileId } = getTestVillage(database);
      const now = Date.now();

      const event = createBuildingLevelChangeEventMock({
        villageId,
        buildingId: 'WHEAT_FIELD',
        buildingFieldId: 1,
        previousLevel: 1,
        level: 2,
        startsAt: now,
      });

      setDeveloperSetting(database, 'isFreeBuildingConstructionEnabled', false);

      const [wood, clay, iron, wheat] = getCreationRules(
        database,
        event,
      ).cost();
      const resources = { wood, clay, iron, wheat };

      expect(resources[resource]).toBeGreaterThan(0);

      resources[resource] -= 1;
      database.exec({
        sql: `
          UPDATE resource_sites
          SET
            wood = $wood,
            clay = $clay,
            iron = $iron,
            wheat = $wheat,
            updated_at = $now
          WHERE
            tile_id = $tile_id;
        `,
        bind: {
          $wood: resources.wood,
          $clay: resources.clay,
          $iron: resources.iron,
          $wheat: resources.wheat,
          $now: now,
          $tile_id: tileId,
        },
      });

      const eventCount = database.selectValue({
        sql: 'SELECT COUNT(*) FROM events;',
        schema: z.number(),
      });

      expect(() =>
        createEvents<'buildingLevelChange'>(database, {
          type: event.type,
          villageId,
          buildingId: event.buildingId,
          buildingFieldId: event.buildingFieldId,
          previousLevel: event.previousLevel,
          level: event.level,
          startsAt: now,
          duration: 1000,
        }),
      ).toThrow('Not enough resources');

      expect(
        database.selectObject({
          sql: 'SELECT wood, clay, iron, wheat, updated_at FROM resource_sites WHERE tile_id = $tile_id;',
          bind: { $tile_id: tileId },
          schema: z.strictObject({
            ...resourcesSchema.shape,
            updated_at: z.number(),
          }),
        }),
      ).toStrictEqual({ ...resources, updated_at: now });

      expect(
        database.selectValue({
          sql: 'SELECT COUNT(*) FROM events;',
          schema: z.number(),
        }),
      ).toBe(eventCount);
    },
  );

  test('should reject a null gathering troop amount before persistence', async () => {
    using database = await prepareTestDatabase();

    expect(() =>
      createEvents(database, {
        type: 'gatherersHutGatheringTrip',
        villageId: 1,
        troops: { PHALANX: null },
      } as never),
    ).toThrow();

    const eventCount = database.selectValue({
      sql: `
        SELECT COUNT(*)
        FROM events
        WHERE type = 'gatherersHutGatheringTrip';
      `,
      schema: z.number(),
    });

    expect(eventCount).toBe(0);
  });
});
