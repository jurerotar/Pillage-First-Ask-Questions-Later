import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
  setTestDeveloperSetting,
} from '@pillage-first/api/testing';
import {
  createBuildingLevelChangeEventMock,
  createGameEventMock,
} from '@pillage-first/mocks/event';
import { createEventDtoSchema } from '@pillage-first/types/dtos/event';
import { resourcesSchema } from '@pillage-first/types/models/resource';
import type { Unit } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import { createEvents } from '../create-event';
import { getCreationRules, insertTestEvents } from './event-resolver-helpers';

describe('createEventDtoSchema', () => {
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
      createGameEventMock('troopMovementAttack', {
        villageId,
        troops: [
          {
            unitId: 'LEGIONNAIRE',
            amount: 40,
            tileId: villageTileId,
            sourceTileId: villageTileId,
          },
        ],
      }),
      createGameEventMock('troopMovementRaid', {
        villageId,
        troops: [
          {
            unitId: 'PRAETORIAN',
            amount: 60,
            tileId: villageTileId,
            sourceTileId: villageTileId,
          },
        ],
      }),
    ];

    insertTestEvents(database, events);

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

      setTestDeveloperSetting(
        database,
        'is_free_building_construction_enabled',
        0,
      );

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

  test('should reject incomplete event payloads before persistence', async () => {
    using database = await prepareTestDatabase();

    expect(() =>
      createEvents(database, {
        type: 'gatherersHutGatheringTrip',
        villageId: 1,
        troops: [{ unitId: 'PHALANX', amount: 1, sourceTileId: 1 }],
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
