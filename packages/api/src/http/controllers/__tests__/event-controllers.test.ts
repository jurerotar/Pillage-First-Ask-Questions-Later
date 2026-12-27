import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  getTestVillage,
  prepareTestDatabase,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { calculateUnitUpgradeCostForLevel } from '@pillage-first/game-assets/utils/units';
import {
  createBuildingDestructionEventMock,
  createBuildingLevelChangeEventMock,
  createResourceTransferEventMock,
  createUnitImprovementEventMock,
} from '@pillage-first/mocks/event';
import { buildingIdSchema } from '@pillage-first/types/models/building';
import { resourcesSchema } from '@pillage-first/types/models/resource';
import { villageSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { setDeveloperSetting } from '../../../cache/developer-settings-cache';
import { selectEventByIdQuery } from '../../../queries/event-queries';
import { updateResourceSiteResourcesByTileIdToValuesQuery } from '../../../queries/resource-site-queries';
import { insertEventFixture } from '../../../utils/__tests__/event-resolver-helpers';
import { insertEvents } from '../../../utils/insert-events';
import { insertScheduledBuildingUpgrade } from '../../../utils/scheduled-building-upgrades';
import {
  cancelConstructionEvent,
  cancelDemolitionEvent,
  cancelUnitImprovementEvent,
  createNewEvents,
  getVillageEvents,
  getVillageEventsByType,
} from '../event-controllers';
import { createControllerArgs } from './utils/controller-args';

const getVillageTileId = (database: DbFacade, villageId: number) =>
  database.selectValue({
    sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
    bind: { $village_id: villageId },
    schema: villageSchema.shape.tileId,
  })!;

describe('event-controllers', () => {
  test('createNewEvents rejects a sixth Roman upgrade even when the resource field slot is free', async () => {
    using database = await prepareTestDatabase();
    const { id: villageId } = getTestVillage(database);

    database.exec({
      sql: `
        UPDATE players
        SET tribe_id = (SELECT id FROM tribe_ids WHERE tribe = 'romans')
        WHERE id = (SELECT player_id FROM villages WHERE id = $village_id)
      `,
      bind: { $village_id: villageId },
    });

    insertEvents(database, [
      createBuildingLevelChangeEventMock({
        villageId,
        buildingFieldId: 38,
        buildingId: 'MAIN_BUILDING',
        previousLevel: 1,
        level: 2,
      }),
    ]);

    for (const level of [3, 4, 5, 6]) {
      insertScheduledBuildingUpgrade(database, {
        villageId,
        buildingId: 'MAIN_BUILDING',
        buildingFieldId: 38,
        level,
      });
    }

    const body = {
      type: 'buildingLevelChange',
      villageId,
      buildingId: 'WOODCUTTER',
      buildingFieldId: 1,
      previousLevel: 0,
      level: 1,
    };

    expect(() =>
      createNewEvents(
        database,
        createControllerArgs<'/events', 'post'>({ body }),
      ),
    ).toThrow('Building construction queue is full');
  });

  test('getVillageEvents should return events for a village', async () => {
    using database = await prepareTestDatabase();

    const villageId = database.selectValue({
      sql: 'SELECT id FROM villages LIMIT 1',
      schema: villageSchema.shape.id,
    })!;

    const event = createBuildingLevelChangeEventMock({
      id: 91_001,
      villageId,
    });

    insertEvents(database, [event]);

    const events = getVillageEvents(
      database,
      createControllerArgs<'/villages/:villageId/events'>({
        path: { villageId },
      }),
    );

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: 'buildingLevelChange',
      villageId,
      buildingFieldId: event.buildingFieldId,
    });
  });

  test('getVillageEventsByType should return events for a village by type', async () => {
    using database = await prepareTestDatabase();

    const villageId = database.selectValue({
      sql: 'SELECT id FROM villages LIMIT 1',
      schema: villageSchema.shape.id,
    })!;

    const event = createBuildingLevelChangeEventMock({
      id: 91_002,
      villageId,
    });

    insertEvents(database, [event]);

    const events = getVillageEventsByType(
      database,
      createControllerArgs<'/villages/:villageId/events/:eventType'>({
        path: { villageId, eventType: 'buildingLevelChange' },
      }),
    );

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: 'buildingLevelChange',
      villageId,
      buildingFieldId: event.buildingFieldId,
    });
  });

  test('cancelConstructionEvent should promote the next scheduled building upgrade', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;

    setDeveloperSetting(database, 'isFreeBuildingConstructionEnabled', true);

    const fields = database.selectObjects({
      sql: `
        SELECT bf.field_id AS fieldId, bf.level, bi.building AS buildingId
        FROM building_fields bf
        JOIN building_ids bi ON bi.id = bf.building_id
        WHERE bf.village_id = $village_id AND bf.field_id <= 18
        ORDER BY bf.field_id
        LIMIT 2;
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({
        fieldId: z.number(),
        level: z.number(),
        buildingId: buildingIdSchema,
      }),
    });

    const [activeField, scheduledField] = fields;

    insertEvents(database, [
      createBuildingLevelChangeEventMock({
        villageId,
        buildingId: activeField.buildingId,
        buildingFieldId: activeField.fieldId,
        previousLevel: activeField.level,
        level: activeField.level + 1,
      }),
    ]);

    insertScheduledBuildingUpgrade(database, {
      villageId,
      buildingId: scheduledField.buildingId,
      buildingFieldId: scheduledField.fieldId,
      level: scheduledField.level + 1,
    });

    const activeEventId = database.selectValue({
      sql: `
        SELECT id
        FROM events
        WHERE village_id = $village_id
          AND type = 'buildingLevelChange'
          AND CAST(JSON_EXTRACT(meta, '$.buildingFieldId') AS INTEGER) =
              $building_field_id;
      `,
      bind: {
        $village_id: villageId,
        $building_field_id: activeField.fieldId,
      },
      schema: z.number(),
    })!;

    cancelConstructionEvent(
      database,
      createControllerArgs<'/events/:eventId', 'delete'>({
        path: { eventId: activeEventId },
      }),
    );

    const result = database.selectObject({
      sql: `
        SELECT
          (SELECT COUNT(*)
           FROM scheduled_building_upgrades
           WHERE village_id = $village_id) AS scheduled,
          (SELECT COUNT(*)
           FROM events
           WHERE village_id = $village_id
             AND type = 'buildingLevelChange'
             AND CAST(JSON_EXTRACT(meta, '$.buildingFieldId') AS INTEGER) =
                 $scheduled_field_id) AS promoted;
      `,
      bind: {
        $village_id: villageId,
        $scheduled_field_id: scheduledField.fieldId,
      },
      schema: z.strictObject({
        scheduled: z.number(),
        promoted: z.number(),
      }),
    });

    expect(result).toStrictEqual({
      scheduled: 0,
      promoted: 1,
    });
  });

  test('cancelConstructionEvent should promote a scheduled upgrade from the freed Roman construction lane', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;

    database.execMulti({
      sql: `UPDATE players
        SET tribe_id = (SELECT id FROM tribe_ids WHERE tribe = 'romans')
        WHERE id = (
          SELECT player_id FROM villages WHERE id = $village_id
        );
      `,
      bind: { $village_id: villageId },
    });

    setDeveloperSetting(database, 'isFreeBuildingConstructionEnabled', true);

    const resourceFields = database.selectObjects({
      sql: `
        SELECT bf.field_id AS fieldId, bf.level, bi.building AS buildingId
        FROM building_fields bf
        JOIN building_ids bi ON bi.id = bf.building_id
        WHERE bf.village_id = $village_id AND bf.field_id <= 18
        ORDER BY bf.field_id
        LIMIT 2;
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({
        fieldId: z.number(),
        level: z.number(),
        buildingId: buildingIdSchema,
      }),
    });

    const villageFields = database.selectObjects({
      sql: `
        SELECT bf.field_id AS fieldId, bf.level, bi.building AS buildingId
        FROM building_fields bf
        JOIN building_ids bi ON bi.id = bf.building_id
        WHERE bf.village_id = $village_id
          AND bf.field_id > 18
          AND bf.level > 0
        ORDER BY bf.field_id
        LIMIT 2;
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({
        fieldId: z.number(),
        level: z.number(),
        buildingId: buildingIdSchema,
      }),
    });

    const [activeResourceField, scheduledResourceField] = resourceFields;
    const [activeVillageField, scheduledVillageField] = villageFields;

    insertEvents(database, [
      createBuildingLevelChangeEventMock({
        villageId,
        buildingId: activeResourceField.buildingId,
        buildingFieldId: activeResourceField.fieldId,
        previousLevel: activeResourceField.level,
        level: activeResourceField.level + 1,
      }),
      createBuildingLevelChangeEventMock({
        villageId,
        buildingId: activeVillageField.buildingId,
        buildingFieldId: activeVillageField.fieldId,
        previousLevel: activeVillageField.level,
        level: activeVillageField.level + 1,
      }),
    ]);

    insertScheduledBuildingUpgrade(database, {
      villageId,
      buildingId: scheduledVillageField.buildingId,
      buildingFieldId: scheduledVillageField.fieldId,
      level: scheduledVillageField.level + 1,
    });

    insertScheduledBuildingUpgrade(database, {
      villageId,
      buildingId: scheduledResourceField.buildingId,
      buildingFieldId: scheduledResourceField.fieldId,
      level: scheduledResourceField.level + 1,
    });

    const activeResourceEventId = database.selectValue({
      sql: `
        SELECT id
        FROM events
        WHERE village_id = $village_id
          AND type = 'buildingLevelChange'
          AND CAST(JSON_EXTRACT(meta, '$.buildingFieldId') AS INTEGER) =
              $building_field_id;
      `,
      bind: {
        $village_id: villageId,
        $building_field_id: activeResourceField.fieldId,
      },
      schema: z.number(),
    })!;

    cancelConstructionEvent(
      database,
      createControllerArgs<'/events/:eventId', 'delete'>({
        path: { eventId: activeResourceEventId },
      }),
    );

    const result = database.selectObject({
      sql: `
        SELECT
          (SELECT COUNT(*)
           FROM events
           WHERE village_id = $village_id
             AND type = 'buildingLevelChange'
             AND CAST(JSON_EXTRACT(meta, '$.buildingFieldId') AS INTEGER) =
                 $scheduled_resource_field_id) AS promotedResource,
          (SELECT COUNT(*)
           FROM scheduled_building_upgrades
           WHERE village_id = $village_id
             AND building_field_id = $scheduled_village_field_id) AS queuedVillage;
      `,
      bind: {
        $village_id: villageId,
        $scheduled_resource_field_id: scheduledResourceField.fieldId,
        $scheduled_village_field_id: scheduledVillageField.fieldId,
      },
      schema: z.strictObject({
        promotedResource: z.number(),
        queuedVillage: z.number(),
      }),
    });

    expect(result).toStrictEqual({
      promotedResource: 1,
      queuedVillage: 1,
    });
  });

  test('getVillageEventsByType should return outgoing and incoming resource transfer events', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events;' });

    const sourceVillage = database.selectObject({
      sql: `
        SELECT id, tile_id AS tileId
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1;
      `,
      bind: { $player_id: PLAYER_ID },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tileId: villageSchema.shape.tileId,
      }),
    })!;

    const targetVillage = createTestVillage(database, 'Target Village');
    const unrelatedVillage = createTestVillage(
      database,
      'Unrelated Target Village',
    );

    insertEvents(database, [
      createResourceTransferEventMock({
        villageId: sourceVillage.id,
        startsAt: 1000,
        duration: 100,
        originTileId: sourceVillage.tileId,
        targetTileId: targetVillage.tileId,
        targetVillageId: targetVillage.id,
        resources: { wood: 100, clay: 50, iron: 25, wheat: 10 },
        merchantAmount: 1,
        repeatRemaining: 0,
        repeatResources: { wood: 100, clay: 50, iron: 25, wheat: 10 },
      }),
      createResourceTransferEventMock({
        villageId: targetVillage.id,
        startsAt: 2000,
        duration: 100,
        originTileId: targetVillage.tileId,
        targetTileId: sourceVillage.tileId,
        targetVillageId: sourceVillage.id,
        resources: { wood: 10, clay: 25, iron: 50, wheat: 100 },
        merchantAmount: 1,
        repeatRemaining: 0,
        repeatResources: { wood: 10, clay: 25, iron: 50, wheat: 100 },
      }),
      createResourceTransferEventMock({
        villageId: targetVillage.id,
        startsAt: 500,
        duration: 100,
        originTileId: targetVillage.tileId,
        targetTileId: unrelatedVillage.tileId,
        targetVillageId: unrelatedVillage.id,
        resources: { wood: 1, clay: 1, iron: 1, wheat: 1 },
        merchantAmount: 1,
        repeatRemaining: 0,
        repeatResources: { wood: 1, clay: 1, iron: 1, wheat: 1 },
      }),
    ]);

    const events = getVillageEventsByType(
      database,
      createControllerArgs<'/villages/:villageId/events/:eventType'>({
        path: { villageId: sourceVillage.id, eventType: 'resourceTransfer' },
      }),
    );

    expect(events).toStrictEqual([
      expect.objectContaining({
        type: 'resourceTransfer',
        villageId: sourceVillage.id,
        targetVillageId: targetVillage.id,
      }),

      expect.objectContaining({
        type: 'resourceTransfer',
        villageId: targetVillage.id,
        targetVillageId: sourceVillage.id,
      }),
    ]);
  });

  test('cancelConstructionEvent should refund resources based on completion %', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const tileId = getVillageTileId(database, villageId);
    const now = 1_000_000;

    vi.useFakeTimers();
    vi.setSystemTime(now);

    const startsAt = now;
    const duration = 100_000;

    const eventId = insertEventFixture(
      database,
      createBuildingLevelChangeEventMock({
        startsAt,
        duration,
        villageId,
        buildingFieldId: 1,
        level: 1,
        previousLevel: 0,
      }),
    );

    // Set low resources to avoid warehouse capacity cap
    database.exec({
      sql: updateResourceSiteResourcesByTileIdToValuesQuery,
      bind: {
        $tile_id: tileId,
        $wood: 100,
        $clay: 100,
        $iron: 100,
        $wheat: 100,
        $updated_at: now,
      },
    });

    cancelConstructionEvent(
      database,
      createControllerArgs<'/events/:eventId', 'delete'>({
        path: { eventId },
      }),
    );

    const finalResources = database.selectObject({
      sql: `
        SELECT wood, clay, iron, wheat
        FROM resource_sites rs
        JOIN villages v ON v.tile_id = rs.tile_id
        WHERE v.id = $village_id
      `,
      bind: { $village_id: villageId },
      schema: resourcesSchema,
    })!;

    // 95% of [70, 40, 60, 20] is [66, 38, 57, 19] after trunc
    expect(finalResources.wood).toBe(100 + 66);
    expect(finalResources.clay).toBe(100 + 38);
    expect(finalResources.iron).toBe(100 + 57);
    expect(finalResources.wheat).toBe(100 + 19);

    vi.useRealTimers();
  });

  test('cancelConstructionEvent should refund proportionally when cancelled at 50% completion', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const tileId = getVillageTileId(database, villageId);
    const startsAt = 1_000_000;
    const duration = 100_000;

    // 50% completion at startsAt + 50000
    const now = startsAt + 50_000;

    vi.useFakeTimers();
    vi.setSystemTime(now);

    const eventId = insertEventFixture(
      database,
      createBuildingLevelChangeEventMock({
        startsAt,
        duration,
        villageId,
        buildingFieldId: 1,
        level: 1,
        previousLevel: 0,
      }),
    );

    // Set low resources to avoid warehouse capacity cap
    database.exec({
      sql: updateResourceSiteResourcesByTileIdToValuesQuery,
      bind: {
        $tile_id: tileId,
        $wood: 100,
        $clay: 100,
        $iron: 100,
        $wheat: 100,
        $updated_at: now,
      },
    });

    cancelConstructionEvent(
      database,
      createControllerArgs<'/events/:eventId', 'delete'>({
        path: { eventId },
      }),
    );

    const finalResources = database.selectObject({
      sql: `
        SELECT wood, clay, iron, wheat
        FROM resource_sites rs
        JOIN villages v ON v.tile_id = rs.tile_id
        WHERE v.id = $village_id
      `,
      bind: { $village_id: villageId },
      schema: resourcesSchema,
    })!;

    // At 50% completion:
    // refundPercentage = 0.95 - (0.5 - 0.05) / (1 - 0.05) = 0.476315...
    // Cost: [70, 40, 60, 20]
    // Wood: trunc(70 * 0.476315) = 33
    // Clay: trunc(40 * 0.476315) = 19
    // Iron: trunc(60 * 0.476315) = 28
    // Wheat: trunc(20 * 0.476315) = 9

    expect(finalResources.wood).toBe(100 + 33);
    expect(finalResources.clay).toBe(100 + 19);
    expect(finalResources.iron).toBe(100 + 28);
    expect(finalResources.wheat).toBe(100 + 9);

    vi.useRealTimers();
  });

  test('cancelConstructionEvent should refund 40% when cancelled at 99% completion', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const tileId = getVillageTileId(database, villageId);
    const startsAt = 1_000_000;
    const duration = 100_000;

    // 99% completion at startsAt + 99000
    const now = startsAt + 99_000;

    vi.useFakeTimers();
    vi.setSystemTime(now);

    const eventId = insertEventFixture(
      database,
      createBuildingLevelChangeEventMock({
        startsAt,
        duration,
        villageId,
        buildingFieldId: 1,
        level: 1,
        previousLevel: 0,
      }),
    );

    // Set low resources to avoid warehouse capacity cap
    database.exec({
      sql: updateResourceSiteResourcesByTileIdToValuesQuery,
      bind: {
        $tile_id: tileId,
        $wood: 100,
        $clay: 100,
        $iron: 100,
        $wheat: 100,
        $updated_at: now,
      },
    });

    cancelConstructionEvent(
      database,
      createControllerArgs<'/events/:eventId', 'delete'>({
        path: { eventId },
      }),
    );

    const finalResources = database.selectObject({
      sql: `
        SELECT wood, clay, iron, wheat
        FROM resource_sites rs
        JOIN villages v ON v.tile_id = rs.tile_id
        WHERE v.id = $village_id
      `,
      bind: { $village_id: villageId },
      schema: resourcesSchema,
    })!;

    // At 99% completion, capped at 40%:
    // Cost: [70, 40, 60, 20]
    // Wood: trunc(70 * 0.4) = 28
    // Clay: trunc(40 * 0.4) = 16
    // Iron: trunc(60 * 0.4) = 24
    // Wheat: trunc(20 * 0.4) = 8

    expect(finalResources.wood).toBe(100 + 28);
    expect(finalResources.clay).toBe(100 + 16);
    expect(finalResources.iron).toBe(100 + 24);
    expect(finalResources.wheat).toBe(100 + 8);

    vi.useRealTimers();
  });

  test('a repeated cancellation cannot remove a replacement upgrade', async () => {
    using database = await prepareTestDatabase();

    const queue = (unitId: 'PHALANX' | 'SWORDSMAN') => {
      const eventId = insertEventFixture(
        database,
        createUnitImprovementEventMock({ villageId: 1, unitId }),
      );

      return eventId;
    };

    const eventId = queue('PHALANX');

    const cancel = () =>
      cancelUnitImprovementEvent(
        database,
        createControllerArgs<
          '/events/unit-improvement-event/:eventId',
          'delete'
        >({
          path: { eventId },
        }),
      );

    cancel();

    const replacementId = queue('SWORDSMAN');

    expect(cancel).not.toThrow();
    expect(
      database.selectValue({
        sql: 'SELECT COUNT(*) FROM events WHERE id = $id;',
        bind: { $id: replacementId },
        schema: z.number(),
      }),
    ).toBe(1);
  });

  test('cancelUnitImprovementEvent should delete the event and refund the full upgrade cost', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const tileId = getVillageTileId(database, villageId);
    const startsAt = Date.now();
    const duration = 100_000;
    const unitId = 'PHALANX'; // Using a standard unit ID
    const level = 1;

    vi.useFakeTimers();
    vi.setSystemTime(startsAt + 10_000); // Set time to somewhere in the middle of the upgrade

    const eventId = insertEventFixture(
      database,
      createUnitImprovementEventMock({
        startsAt,
        duration,
        villageId,
        unitId,
        level,
      }),
    );

    // Set baseline resources to avoid warehouse capacity caps during refund
    database.exec({
      sql: updateResourceSiteResourcesByTileIdToValuesQuery,
      bind: {
        $tile_id: tileId,
        $wood: 100,
        $clay: 100,
        $iron: 100,
        $wheat: 100,
        $updated_at: startsAt,
      },
    });

    // Execute the controller
    cancelUnitImprovementEvent(
      database,
      createControllerArgs<'/events/unit-improvement-event/:eventId', 'delete'>(
        {
          path: { eventId },
        },
      ),
    );

    // Fetch final resources
    const finalResources = database.selectObject({
      sql: `
      SELECT wood, clay, iron, wheat
      FROM resource_sites rs
      JOIN villages v ON v.tile_id = rs.tile_id
      WHERE v.id = $village_id
    `,
      bind: { $village_id: villageId },
      schema: resourcesSchema,
    })!;

    // Determine the expected refund amount dynamically to avoid test breakage on balance changes
    const expectedRefund = calculateUnitUpgradeCostForLevel(unitId, level);

    // Assert that resources were properly refunded
    expect(finalResources.wood).toBe(100 + expectedRefund[0]);
    expect(finalResources.clay).toBe(100 + expectedRefund[1]);
    expect(finalResources.iron).toBe(100 + expectedRefund[2]);
    expect(finalResources.wheat).toBe(100 + expectedRefund[3]);

    // Assert that the event was actually deleted
    const deletedEvent = database.selectObject({
      sql: selectEventByIdQuery,
      bind: { $event_id: eventId },
      schema: z.object({ id: z.number() }).optional(),
    });

    expect(deletedEvent).toBeUndefined();

    vi.useRealTimers();
  });

  test('cancelDemolitionEvent should remove only demolition event in village', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const otherVillageId = 2;
    const now = Date.now();

    insertEvents(database, [
      createBuildingDestructionEventMock({
        startsAt: now,
        duration: 10_000,
        villageId,
        buildingFieldId: 26,
        previousLevel: 10,
      }),
      createBuildingLevelChangeEventMock({
        startsAt: now,
        duration: 10_000,
        villageId,
        buildingFieldId: 15,
        previousLevel: 1,
        level: 2,
      }),
      createBuildingLevelChangeEventMock({
        startsAt: now,
        duration: 10_000,
        villageId: otherVillageId,
        buildingFieldId: 26,
        previousLevel: 5,
        level: 4,
      }),
    ]);

    cancelDemolitionEvent(
      database,
      createControllerArgs<'/villages/:villageId/events/demolition', 'delete'>({
        path: { villageId },
      }),
    );

    const remainingEvents = database.selectObjects({
      sql: `
        SELECT
          type,
          village_id AS villageId,
          CAST(
            COALESCE(
              JSON_EXTRACT(meta, '$.previousLevel'),
              JSON_EXTRACT(meta, '$.previous_level')
            ) AS INTEGER
          ) AS previousLevel,
          CAST(
            COALESCE(
              JSON_EXTRACT(meta, '$.level'),
              JSON_EXTRACT(meta, '$.target_level')
            ) AS INTEGER
          ) AS level
        FROM
          events
        WHERE
          village_id IN ($village_id, $other_village_id)
          AND type IN ('buildingLevelChange', 'buildingDestruction')
      `,
      bind: {
        $village_id: villageId,
        $other_village_id: otherVillageId,
      },
      schema: z.strictObject({
        type: z.string(),
        villageId: z.number(),
        previousLevel: z.number(),
        level: z.number(),
      }),
    });

    expect(remainingEvents).toHaveLength(2);
    expect(
      remainingEvents.some(
        (event) =>
          event.type === 'buildingLevelChange' &&
          event.villageId === villageId &&
          event.previousLevel < event.level,
      ),
    ).toBe(true);
    expect(
      remainingEvents.some(
        (event) =>
          event.type === 'buildingLevelChange' &&
          event.villageId === otherVillageId &&
          event.previousLevel > event.level,
      ),
    ).toBe(true);
  });

  test('cancelDemolitionEvent should remove downgrade buildingLevelChange event in village', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const now = Date.now();

    insertEvents(database, [
      createBuildingLevelChangeEventMock({
        startsAt: now,
        duration: 10_000,
        villageId,
        buildingFieldId: 26,
        previousLevel: 8,
        level: 7,
      }),
    ]);

    cancelDemolitionEvent(
      database,
      createControllerArgs<'/villages/:villageId/events/demolition', 'delete'>({
        path: { villageId },
      }),
    );

    const hasDemolitionEventsInVillage = database.selectValue({
      sql: `
        SELECT
          EXISTS(
            SELECT
              1
            FROM
              events
            WHERE
              village_id = $village_id
              AND (
                type = 'buildingDestruction'
                OR (
                  type = 'buildingLevelChange'
                  AND CAST(JSON_EXTRACT(meta, '$.previousLevel') AS INTEGER) >
                    CAST(JSON_EXTRACT(meta, '$.level') AS INTEGER)
                )
              )
          )
      `,
      bind: {
        $village_id: villageId,
      },
      schema: z.number(),
    });

    expect(hasDemolitionEventsInVillage).toBe(0);
  });
});
