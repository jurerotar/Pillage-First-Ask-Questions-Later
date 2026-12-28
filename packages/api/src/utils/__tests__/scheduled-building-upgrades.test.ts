import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  prepareTestDatabase,
  setTestBuildingLevel,
  setTestVillageResources,
} from '@pillage-first/api/testing';
import { calculateBuildingCostForLevel } from '@pillage-first/game-assets/utils/buildings';
import {
  createBuildingConstructionEventMock,
  createBuildingLevelChangeEventMock,
} from '@pillage-first/mocks/event';
import {
  type Building,
  buildingIdSchema,
} from '@pillage-first/types/models/building';
import { resourcesSchema } from '@pillage-first/types/models/resource';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { setDeveloperSetting } from '../../cache/developer-settings-cache';
import { createSchedulerDataSource } from '../../http/events/scheduler/scheduler-data-source';
import * as notificationPort from '../../worker/notification-port';
import { createBuildingPlaceholder } from '../buildings';
import { createEvents } from '../create-event';
import { insertEvents } from '../insert-events';
import {
  insertScheduledBuildingUpgrade,
  promoteNextScheduledBuildingUpgrade,
  selectScheduledBuildingUpgrades,
} from '../scheduled-building-upgrades';
import { getVillageTileId } from '../village';

const expectAtMostOneActiveConstructionPerLane = (
  database: DbFacade,
  villageId: number,
) => {
  const violations = database.selectObjects({
    sql: `
      WITH active_building_events AS (
        SELECT
          CAST(JSON_EXTRACT(e.meta, '$.buildingFieldId') AS INTEGER) AS field_id,
          ti.tribe
        FROM events e
        JOIN villages v ON v.id = e.village_id
        JOIN players p ON p.id = v.player_id
        JOIN tribe_ids ti ON ti.id = p.tribe_id
        WHERE e.village_id = $village_id
          AND (
            e.type = 'buildingConstruction'
            OR (
              e.type = 'buildingLevelChange'
              AND CAST(JSON_EXTRACT(e.meta, '$.level') AS INTEGER) >
                  CAST(JSON_EXTRACT(e.meta, '$.previousLevel') AS INTEGER)
            )
          )
      ),
      active_lanes AS (
        SELECT
          CASE
            WHEN tribe = 'romans' AND field_id <= 18 THEN 'resource'
            WHEN tribe = 'romans' THEN 'village'
            ELSE 'single'
          END AS lane
        FROM active_building_events
      )
      SELECT lane, COUNT(*) AS active
      FROM active_lanes
      GROUP BY lane
      HAVING COUNT(*) > 1;
    `,
    bind: { $village_id: villageId },
    schema: z.strictObject({
      lane: z.string(),
      active: z.number(),
    }),
  });

  expect(violations).toStrictEqual([]);
};

describe('scheduled building upgrades', () => {
  test.each([
    ['GREAT_WAREHOUSE', 'WAREHOUSE'],
    ['GREAT_GRANARY', 'GRANARY'],
  ] as const)(
    'reports unmet %s alternatives as one OR group',
    async (buildingId, regularBuildingId) => {
      using database = await prepareTestDatabase();
      using _enabled = vi
        .spyOn(notificationPort, 'areWorkerNotificationsEnabled')
        .mockReturnValue(true);
      using postWorkerMessage = vi.spyOn(notificationPort, 'postWorkerMessage');
      const villageId = 1;
      const buildingFieldId = 37;

      database.exec({
        sql: `
          UPDATE building_fields SET level = 10
          WHERE village_id = $village_id
            AND building_id = (SELECT id FROM building_ids WHERE building = 'MAIN_BUILDING');
        `,
        bind: { $village_id: villageId },
      });
      createBuildingPlaceholder(
        database,
        villageId,
        buildingFieldId,
        buildingId,
      );
      insertScheduledBuildingUpgrade(database, {
        villageId,
        buildingId,
        buildingFieldId,
        level: 1,
      });

      promoteNextScheduledBuildingUpgrade(createEvents, database, villageId);

      const reasonDetail = {
        type: 'missing-requirements',
        unmetRequirements: [
          {
            type: 'or',
            requirements: [
              {
                buildingId: regularBuildingId,
                requiredLevel: 20,
                currentLevel: null,
              },
              { buildingId, requiredLevel: 20, currentLevel: null },
            ],
          },
        ],
      };
      const persistedDetail = database.selectValue({
        sql: `
          SELECT reason_detail_json
          FROM scheduled_construction_cancellation_reports
          WHERE village_id = $village_id AND field_id = $field_id;
        `,
        bind: { $village_id: villageId, $field_id: buildingFieldId },
        schema: z.string(),
      });

      expect(JSON.parse(persistedDetail!)).toStrictEqual(reasonDetail);
      expect(postWorkerMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          eventKey: 'scheduled-building-construction:cancelled',
          reasonDetail,
        }),
      );
    },
  );

  test('uses a JSON-safe unlimited amount in cancellation reports and notifications', async () => {
    using database = await prepareTestDatabase();
    using _enabled = vi
      .spyOn(notificationPort, 'areWorkerNotificationsEnabled')
      .mockReturnValue(true);
    using postWorkerMessage = vi.spyOn(notificationPort, 'postWorkerMessage');
    const villageId = 1;
    const buildingFieldId = 38;

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND source_specifier IN (36, 37, $field_id);
      `,
      bind: { $village_id: villageId, $field_id: buildingFieldId },
    });

    database.exec({
      sql: `
        DELETE FROM building_fields
        WHERE village_id = $village_id AND field_id IN (36, 37, $field_id);
      `,
      bind: { $village_id: villageId, $field_id: buildingFieldId },
    });

    createBuildingPlaceholder(database, villageId, 36, 'MAIN_BUILDING');
    createBuildingPlaceholder(database, villageId, 37, 'GRANARY');
    database.exec({
      sql: `
        UPDATE building_fields
        SET level = 1
        WHERE village_id = $village_id
          AND field_id IN (36, 37);
      `,
      bind: { $village_id: villageId },
    });

    createBuildingPlaceholder(database, villageId, buildingFieldId, 'GRANARY');
    insertScheduledBuildingUpgrade(database, {
      villageId,
      buildingId: 'GRANARY',
      buildingFieldId,
      level: 1,
    });

    promoteNextScheduledBuildingUpgrade(createEvents, database, villageId);

    const reasonDetail = {
      type: 'missing-requirements',
      unmetRequirements: [{ type: 'amount', amount: null }],
    };

    const persistedDetail = database.selectValue({
      sql: `
        SELECT reason_detail_json
        FROM scheduled_construction_cancellation_reports
        WHERE village_id = $village_id AND field_id = $field_id;
      `,
      bind: { $village_id: villageId, $field_id: buildingFieldId },
      schema: z.string(),
    });

    expect(JSON.parse(persistedDetail!)).toStrictEqual(reasonDetail);
    expect(postWorkerMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        eventKey: 'scheduled-building-construction:cancelled',
        reasonDetail,
      }),
    );
  });

  test('promotes the first upgrade when all five queue slots are taken', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;

    for (const level of [2, 3, 4, 5, 6]) {
      insertScheduledBuildingUpgrade(database, {
        villageId,
        buildingId: 'MAIN_BUILDING',
        buildingFieldId: 38,
        level,
      });
    }

    promoteNextScheduledBuildingUpgrade(createEvents, database, villageId);

    expect(
      selectScheduledBuildingUpgrades(database, villageId).map(
        ({ level }) => level,
      ),
    ).toStrictEqual([3, 4, 5, 6]);
  });

  test('starts only the first queued upgrade for a non-Roman village', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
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

    database.execMulti({
      sql: `
        UPDATE players
        SET
          tribe_id = (SELECT id FROM tribe_ids WHERE tribe = 'gauls')
        WHERE
          id = (SELECT player_id FROM villages WHERE id = $village_id);
      `,
      bind: { $village_id: villageId },
    });

    database.exec({
      sql: `
        INSERT INTO scheduled_building_upgrades
          (building_id, village_id, building_field_id, level)
        VALUES
          ((SELECT id FROM building_ids WHERE building = $building_1), $village_id, $field_1, $level_1),
          ((SELECT id FROM building_ids WHERE building = $building_2), $village_id, $field_2, $level_2);
      `,
      bind: {
        $village_id: villageId,
        $building_1: fields[0].buildingId,
        $field_1: fields[0].fieldId,
        $level_1: fields[0].level + 1,
        $building_2: fields[1].buildingId,
        $field_2: fields[1].fieldId,
        $level_2: fields[1].level + 1,
      },
    });

    promoteNextScheduledBuildingUpgrade(createEvents, database, villageId);

    const counts = database.selectObject({
      sql: `
        SELECT
          (SELECT COUNT(*) FROM events
           WHERE village_id = $village_id AND type = 'buildingLevelChange') AS active,
          (SELECT COUNT(*) FROM scheduled_building_upgrades
           WHERE village_id = $village_id) AS scheduled;
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({ active: z.number(), scheduled: z.number() }),
    });

    expect(counts).toStrictEqual({ active: 1, scheduled: 1 });

    const firstActiveField = database.selectValue({
      sql: `
        SELECT CAST(JSON_EXTRACT(meta, '$.buildingFieldId') AS INTEGER)
        FROM events
        WHERE village_id = $village_id AND type = 'buildingLevelChange';
      `,
      bind: { $village_id: villageId },
      schema: z.number(),
    });

    expect(firstActiveField).toBe(fields[0].fieldId);

    database.exec({
      sql: `
        DELETE FROM events
        WHERE village_id = $village_id AND type = 'buildingLevelChange';
      `,
      bind: { $village_id: villageId },
    });

    promoteNextScheduledBuildingUpgrade(createEvents, database, villageId);

    const promoted = database.selectObject({
      sql: `
        SELECT
          CAST(JSON_EXTRACT(meta, '$.buildingFieldId') AS INTEGER) AS fieldId,
          (SELECT COUNT(*) FROM scheduled_building_upgrades
           WHERE village_id = $village_id) AS scheduled
        FROM events
        WHERE village_id = $village_id AND type = 'buildingLevelChange';
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({ fieldId: z.number(), scheduled: z.number() }),
    });

    expect(promoted).toStrictEqual({
      fieldId: fields[1].fieldId,
      scheduled: 0,
    });
  });

  test('does not promote a scheduled upgrade while a new building is constructing', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const field = database.selectObject({
      sql: `
        SELECT bf.field_id AS fieldId, bf.level, bi.building AS buildingId
        FROM building_fields bf
        JOIN building_ids bi ON bi.id = bf.building_id
        WHERE bf.village_id = $village_id AND bf.field_id <= 18
        ORDER BY bf.field_id
        LIMIT 1;
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({
        fieldId: z.number(),
        level: z.number(),
        buildingId: buildingIdSchema,
      }),
    })!;

    insertEvents(database, [
      createBuildingConstructionEventMock({
        villageId,
        buildingId: 'CRANNY',
        buildingFieldId: 25,
      }),
    ]);

    database.exec({
      sql: `
        INSERT INTO scheduled_building_upgrades
          (building_id, village_id, building_field_id, level)
        VALUES (
          (SELECT id FROM building_ids WHERE building = $building_id),
          $village_id,
          $field_id,
          $level
        );
      `,
      bind: {
        $building_id: field.buildingId,
        $village_id: villageId,
        $field_id: field.fieldId,
        $level: field.level + 1,
      },
    });

    promoteNextScheduledBuildingUpgrade(createEvents, database, villageId);

    const counts = database.selectObject({
      sql: `
        SELECT
          (SELECT COUNT(*) FROM events
           WHERE village_id = $village_id
             AND type IN ('buildingConstruction', 'buildingLevelChange')) AS active,
          (SELECT COUNT(*) FROM scheduled_building_upgrades
           WHERE village_id = $village_id) AS scheduled;
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({ active: z.number(), scheduled: z.number() }),
    });

    expect(counts).toStrictEqual({ active: 1, scheduled: 1 });
  });

  test('queue-full stops without deleting or trying later scheduled upgrades', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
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

    insertEvents(database, [
      createBuildingConstructionEventMock({
        villageId,
        buildingId: 'CRANNY',
        buildingFieldId: 25,
      }),
    ]);

    for (const field of fields) {
      insertScheduledBuildingUpgrade(database, {
        villageId,
        buildingId: field.buildingId,
        buildingFieldId: field.fieldId,
        level: field.level + 1,
      });
    }

    const promote = vi.fn(createEvents);

    promoteNextScheduledBuildingUpgrade(promote, database, villageId);

    expect(promote).not.toHaveBeenCalled();

    const result = database.selectObject({
      sql: `
        SELECT
          (SELECT COUNT(*)
           FROM events
           WHERE village_id = $village_id
             AND type = 'buildingLevelChange') AS promoted,
          (SELECT COUNT(*)
           FROM scheduled_building_upgrades
           WHERE village_id = $village_id) AS scheduled,
          GROUP_CONCAT(building_field_id, ',') AS scheduledFieldIds
        FROM scheduled_building_upgrades
        WHERE village_id = $village_id;
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({
        promoted: z.number(),
        scheduled: z.number(),
        scheduledFieldIds: z.string(),
      }),
    });

    expect(result).toStrictEqual({
      promoted: 0,
      scheduled: 2,
      scheduledFieldIds: fields.map(({ fieldId }) => fieldId).join(','),
    });
  });

  test('promotes only the next queued upgrade for Romans', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;

    database.execMulti({
      sql: `
        UPDATE players
        SET tribe_id = (SELECT id FROM tribe_ids WHERE tribe = 'romans')
        WHERE id = (SELECT player_id FROM villages WHERE id = $village_id);
      `,
      bind: { $village_id: villageId },
    });

    const fields = database.selectObjects({
      sql: `
        SELECT bf.field_id AS fieldId, bf.level, bi.building AS buildingId
        FROM building_fields bf
        JOIN building_ids bi ON bi.id = bf.building_id
        WHERE bf.village_id = $village_id
          AND (bf.field_id <= 18 OR bf.level > 0)
        ORDER BY bf.field_id;
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({
        fieldId: z.number(),
        level: z.number(),
        buildingId: buildingIdSchema,
      }),
    });

    const resourceField = fields.find(({ fieldId }) => fieldId <= 18)!;
    const villageField = fields.find(({ fieldId }) => fieldId > 18)!;

    for (const field of [resourceField, villageField]) {
      insertScheduledBuildingUpgrade(database, {
        villageId,
        buildingId: field.buildingId,
        buildingFieldId: field.fieldId,
        level: field.level + 1,
      });
    }

    promoteNextScheduledBuildingUpgrade(createEvents, database, villageId);

    const result = database.selectObject({
      sql: `
        SELECT
          CAST(JSON_EXTRACT(meta, '$.buildingFieldId') AS INTEGER) AS fieldId,
          (SELECT COUNT(*) FROM scheduled_building_upgrades
           WHERE village_id = $village_id) AS scheduled
        FROM events
        WHERE village_id = $village_id AND type = 'buildingLevelChange'
        ORDER BY id
        LIMIT 1;
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({
        fieldId: z.number(),
        scheduled: z.number(),
      }),
    });

    expect(result).toStrictEqual({
      fieldId: resourceField.fieldId,
      scheduled: 1,
    });
  });

  test('lane-filtered promotion preserves the Roman active construction invariant', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;

    database.execMulti({
      sql: `
        UPDATE players
        SET tribe_id = (SELECT id FROM tribe_ids WHERE tribe = 'romans')
        WHERE id = (SELECT player_id FROM villages WHERE id = $village_id);
      `,
      bind: { $village_id: villageId },
    });

    setDeveloperSetting(database, 'isFreeBuildingConstructionEnabled', true);

    const resourceField = database.selectObject({
      sql: `
        SELECT bf.field_id AS fieldId, bf.level, bi.building AS buildingId
        FROM building_fields bf
        JOIN building_ids bi ON bi.id = bf.building_id
        WHERE bf.village_id = $village_id AND bf.field_id <= 18
        ORDER BY bf.field_id
        LIMIT 1;
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({
        fieldId: z.number(),
        level: z.number(),
        buildingId: buildingIdSchema,
      }),
    })!;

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

    const [activeVillageField, queuedVillageField] = villageFields;

    insertEvents(database, [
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
      buildingId: queuedVillageField.buildingId,
      buildingFieldId: queuedVillageField.fieldId,
      level: queuedVillageField.level + 1,
    });

    insertScheduledBuildingUpgrade(database, {
      villageId,
      buildingId: resourceField.buildingId,
      buildingFieldId: resourceField.fieldId,
      level: resourceField.level + 1,
    });

    promoteNextScheduledBuildingUpgrade(
      createEvents,
      database,
      villageId,
      undefined,
      resourceField.fieldId,
    );

    expectAtMostOneActiveConstructionPerLane(database, villageId);

    const result = database.selectObject({
      sql: `
        SELECT
          (SELECT COUNT(*)
           FROM events
           WHERE village_id = $village_id
             AND type = 'buildingLevelChange'
             AND CAST(JSON_EXTRACT(meta, '$.buildingFieldId') AS INTEGER) =
                 $resource_field_id) AS promotedResource,
          (SELECT COUNT(*)
           FROM scheduled_building_upgrades
           WHERE village_id = $village_id
             AND building_field_id = $queued_village_field_id) AS queuedVillage;
      `,
      bind: {
        $village_id: villageId,
        $resource_field_id: resourceField.fieldId,
        $queued_village_field_id: queuedVillageField.fieldId,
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

  test('rolls back a failed Warehouse start and can retry the same queue', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const tileId = getVillageTileId(database, villageId);
    const buildingFieldId = 37;
    const resources = { wood: 500, clay: 500, iron: 500, wheat: 500 };
    const completesAt = Date.now();
    const mainBuilding = database.selectObject({
      sql: `
        SELECT bf.field_id AS fieldId, bf.level
        FROM building_fields bf
        JOIN building_ids bi ON bi.id = bf.building_id
        WHERE bf.village_id = $village_id AND bi.building = 'MAIN_BUILDING';
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({ fieldId: z.number(), level: z.number() }),
    })!;

    setTestBuildingLevel(database, villageId, 'WAREHOUSE', 1, buildingFieldId);
    setTestVillageResources(database, tileId, resources, completesAt);
    insertEvents(database, [
      createBuildingLevelChangeEventMock({
        villageId,
        buildingFieldId: mainBuilding.fieldId,
        previousLevel: mainBuilding.level,
        level: mainBuilding.level + 1,
        startsAt: completesAt - 1000,
        duration: 1000,
      }),
    ]);

    for (const level of [2, 3, 4]) {
      insertScheduledBuildingUpgrade(database, {
        villageId,
        buildingId: 'WAREHOUSE',
        buildingFieldId,
        level,
      });
    }

    const getBalance = () =>
      database.selectObject({
        sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
        bind: { $tile_id: tileId },
        schema: resourcesSchema,
      });
    const getActiveConstruction = () =>
      database.selectObject({
        sql: `
          SELECT id, json_extract(meta, '$.buildingId') AS buildingId,
            json_extract(meta, '$.level') AS level
          FROM events
          WHERE village_id = $village_id AND type = 'buildingLevelChange';
        `,
        bind: { $village_id: villageId },
        schema: z.strictObject({
          id: z.number(),
          buildingId: buildingIdSchema,
          level: z.number(),
        }),
      });
    const predecessor = getActiveConstruction()!;
    const queue = selectScheduledBuildingUpgrades(database, villageId);
    const scheduler = createSchedulerDataSource(database);
    database.execMulti({
      sql: `
        CREATE TEMP TRIGGER fail_warehouse_start
        BEFORE INSERT ON events
        WHEN NEW.type = 'buildingLevelChange'
          AND json_extract(NEW.meta, '$.buildingId') = 'WAREHOUSE'
        BEGIN
          SELECT RAISE(ABORT, 'simulated Warehouse event insertion failure');
        END;
      `,
    });

    expect(() => scheduler.resolveEvents([predecessor.id])).toThrow(
      'simulated Warehouse event insertion failure',
    );
    expect(getBalance()).toStrictEqual(resources);
    expect(selectScheduledBuildingUpgrades(database, villageId)).toStrictEqual(
      queue,
    );
    expect(getActiveConstruction()).toStrictEqual(predecessor);

    database.exec({ sql: 'DROP TRIGGER fail_warehouse_start;' });
    scheduler.resolveEvents([predecessor.id]);

    expect(getActiveConstruction()).toMatchObject({
      buildingId: 'WAREHOUSE',
      level: 2,
    });
    expect(selectScheduledBuildingUpgrades(database, villageId)).toStrictEqual(
      queue.slice(1),
    );
    const [wood, clay, iron, wheat] = calculateBuildingCostForLevel(
      'WAREHOUSE',
      2,
    );
    expect(getBalance()).toStrictEqual({
      wood: resources.wood - wood,
      clay: resources.clay - clay,
      iron: resources.iron - iron,
      wheat: resources.wheat - wheat,
    });
  });

  test('removes an unaffordable upgrade and all dependent levels', async () => {
    using database = await prepareTestDatabase();
    using postWorkerMessage = vi.spyOn(notificationPort, 'postWorkerMessage');
    const villageId = 1;
    const field = database.selectObject({
      sql: `
        SELECT bf.field_id AS fieldId, bf.level, bi.building AS buildingId
        FROM building_fields bf
        JOIN building_ids bi ON bi.id = bf.building_id
        WHERE bf.village_id = $village_id AND bf.field_id <= 18
        LIMIT 1;
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({
        fieldId: z.number(),
        level: z.number(),
        buildingId: buildingIdSchema,
      }),
    })!;

    database.exec({
      sql: `
        UPDATE resource_sites
        SET wood = 0, clay = 0, iron = 0, wheat = 0
        WHERE tile_id = (SELECT tile_id FROM villages WHERE id = $village_id);
      `,
      bind: { $village_id: villageId },
    });

    for (const level of [field.level + 1, field.level + 2]) {
      insertScheduledBuildingUpgrade(database, {
        villageId,
        buildingId: field.buildingId,
        buildingFieldId: field.fieldId,
        level,
      });
    }

    promoteNextScheduledBuildingUpgrade(createEvents, database, villageId);

    expect(
      database.selectValue({
        sql: `
          SELECT COUNT(*) FROM scheduled_building_upgrades
          WHERE village_id = $village_id AND building_field_id = $field_id;
        `,
        bind: {
          $village_id: villageId,
          $field_id: field.fieldId,
        },
        schema: z.number(),
      }),
    ).toBe(0);
    expect(
      database.selectObject({
        sql: `
          SELECT
            sch.level,
            sch.field_id AS fieldId,
            bi.building AS buildingId
          FROM scheduled_building_construction_cancellation_history sch
          JOIN building_ids bi ON bi.id = sch.building_id
          WHERE sch.village_id = $village_id;
        `,
        bind: { $village_id: villageId },
        schema: z.strictObject({
          level: z.number(),
          fieldId: z.number(),
          buildingId: buildingIdSchema,
        }),
      }),
    ).toStrictEqual({
      level: field.level + 1,
      fieldId: field.fieldId,
      buildingId: field.buildingId,
    });
    expect(
      database.selectObject({
        sql: `
          SELECT
            rti.report_type AS reportType,
            roi.report_outcome AS reportOutcome,
            sccr.field_id AS fieldId,
            bi.building AS buildingId,
            sccr.level,
            sccr.reason
          FROM scheduled_construction_cancellation_reports sccr
          JOIN reports r ON r.id = sccr.report_id
          JOIN report_type_ids rti ON rti.id = r.type_id
          JOIN report_outcome_ids roi ON roi.id = r.report_outcome_id
          JOIN building_ids bi ON bi.id = sccr.building_id
          WHERE sccr.village_id = $village_id;
        `,
        bind: { $village_id: villageId },
        schema: z.strictObject({
          reportType: z.literal('scheduledConstructionCancellation'),
          reportOutcome: z.literal('scheduledConstructionCancelled'),
          fieldId: z.number(),
          buildingId: buildingIdSchema,
          level: z.number(),
          reason: z.literal('missing-resources'),
        }),
      }),
    ).toStrictEqual({
      reportType: 'scheduledConstructionCancellation',
      reportOutcome: 'scheduledConstructionCancelled',
      fieldId: field.fieldId,
      buildingId: field.buildingId,
      level: field.level + 1,
      reason: 'missing-resources',
    });
    expect(postWorkerMessage).not.toHaveBeenCalled();
  });

  test('removes an invalid head candidate and promotes the next candidate', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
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

    const [invalidField, validField] = fields;

    const invalidLevel = invalidField.level + 5;
    const validLevel = validField.level + 1;
    const validCost = calculateBuildingCostForLevel(
      validField.buildingId,
      validLevel,
    );

    database.exec({
      sql: `
        UPDATE resource_sites
        SET
          wood = $wood,
          clay = $clay,
          iron = $iron,
          wheat = $wheat
        WHERE tile_id = (SELECT tile_id FROM villages WHERE id = $village_id);
      `,
      bind: {
        $village_id: villageId,
        $wood: validCost[0],
        $clay: validCost[1],
        $iron: validCost[2],
        $wheat: validCost[3],
      },
    });

    insertScheduledBuildingUpgrade(database, {
      villageId,
      buildingId: invalidField.buildingId,
      buildingFieldId: invalidField.fieldId,
      level: invalidLevel,
    });

    insertScheduledBuildingUpgrade(database, {
      villageId,
      buildingId: invalidField.buildingId,
      buildingFieldId: invalidField.fieldId,
      level: invalidLevel + 1,
    });

    insertScheduledBuildingUpgrade(database, {
      villageId,
      buildingId: validField.buildingId,
      buildingFieldId: validField.fieldId,
      level: validLevel,
    });

    promoteNextScheduledBuildingUpgrade(createEvents, database, villageId);

    const promoted = database.selectObject({
      sql: `
        SELECT
          CAST(JSON_EXTRACT(meta, '$.buildingFieldId') AS INTEGER) AS fieldId,
          (SELECT COUNT(*) FROM scheduled_building_upgrades
           WHERE village_id = $village_id) AS scheduled
        FROM events
        WHERE village_id = $village_id AND type = 'buildingLevelChange';
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({
        fieldId: z.number(),
        scheduled: z.number(),
      }),
    });

    expect(promoted).toStrictEqual({
      fieldId: validField.fieldId,
      scheduled: 0,
    });
  });

  test('removes invalid candidates until the scheduled queue is empty', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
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

    database.exec({
      sql: `
        UPDATE resource_sites
        SET wood = 0, clay = 0, iron = 0, wheat = 0
        WHERE tile_id = (SELECT tile_id FROM villages WHERE id = $village_id);
      `,
      bind: { $village_id: villageId },
    });

    for (const field of fields) {
      insertScheduledBuildingUpgrade(database, {
        villageId,
        buildingId: field.buildingId,
        buildingFieldId: field.fieldId,
        level: field.level + 1,
      });
    }

    promoteNextScheduledBuildingUpgrade(createEvents, database, villageId);

    const counts = database.selectObject({
      sql: `
        SELECT
          (SELECT COUNT(*)
           FROM events
           WHERE village_id = $village_id
             AND type = 'buildingLevelChange') AS promoted,
          (SELECT COUNT(*)
           FROM scheduled_building_upgrades
           WHERE village_id = $village_id) AS scheduled;
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({
        promoted: z.number(),
        scheduled: z.number(),
      }),
    });

    expect(counts).toStrictEqual({
      promoted: 0,
      scheduled: 0,
    });
  });

  test('removes a failed level-one placeholder and continues to the next candidate', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const placeholderFieldId = 25;
    const placeholderBuildingId: Building['id'] = 'TREASURY';
    const validField = database.selectObject({
      sql: `
        SELECT bf.field_id AS fieldId, bf.level, bi.building AS buildingId
        FROM building_fields bf
        JOIN building_ids bi ON bi.id = bf.building_id
        WHERE bf.village_id = $village_id AND bf.field_id <= 18
        ORDER BY bf.field_id
        LIMIT 1;
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({
        fieldId: z.number(),
        level: z.number(),
        buildingId: buildingIdSchema,
      }),
    })!;

    const validLevel = validField.level + 1;
    const validCost = calculateBuildingCostForLevel(
      validField.buildingId,
      validLevel,
    );

    const bind = {
      $village_id: villageId,
      $placeholder_field_id: placeholderFieldId,
    };

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE
          tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND source_specifier = $placeholder_field_id;
      `,
      bind,
    });

    database.exec({
      sql: `
        DELETE FROM building_fields
        WHERE
          village_id = $village_id
          AND field_id = $placeholder_field_id;
      `,
      bind,
    });

    database.exec({
      sql: `
        UPDATE resource_sites
        SET
          wood = $wood,
          clay = $clay,
          iron = $iron,
          wheat = $wheat
        WHERE tile_id = (SELECT tile_id FROM villages WHERE id = $village_id);
      `,
      bind: {
        $village_id: villageId,
        $wood: validCost[0],
        $clay: validCost[1],
        $iron: validCost[2],
        $wheat: validCost[3],
      },
    });

    createBuildingPlaceholder(
      database,
      villageId,
      placeholderFieldId,
      placeholderBuildingId,
    );

    insertScheduledBuildingUpgrade(database, {
      villageId,
      buildingId: placeholderBuildingId,
      buildingFieldId: placeholderFieldId,
      level: 1,
    });

    insertScheduledBuildingUpgrade(database, {
      villageId,
      buildingId: validField.buildingId,
      buildingFieldId: validField.fieldId,
      level: validLevel,
    });

    promoteNextScheduledBuildingUpgrade(createEvents, database, villageId);

    const result = database.selectObject({
      sql: `
        SELECT
          (SELECT COUNT(*)
           FROM building_fields
           WHERE village_id = $village_id
             AND field_id = $placeholder_field_id) AS placeholderFields,
          (SELECT COUNT(*)
           FROM effects
           WHERE tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
             AND source_specifier = $placeholder_field_id
             AND source_id = (
               SELECT id FROM effect_source_ids WHERE source = 'building'
             )) AS placeholderEffects,
          CAST(JSON_EXTRACT(events.meta, '$.buildingFieldId') AS INTEGER) AS promotedFieldId
        FROM events
        WHERE village_id = $village_id
          AND type = 'buildingLevelChange';
      `,
      bind: {
        $village_id: villageId,
        $placeholder_field_id: placeholderFieldId,
      },
      schema: z.strictObject({
        placeholderFields: z.number(),
        placeholderEffects: z.number(),
        promotedFieldId: z.number(),
      }),
    });

    expect(result).toStrictEqual({
      placeholderFields: 0,
      placeholderEffects: 0,
      promotedFieldId: validField.fieldId,
    });
  });

  test('removes scheduled construction with missing requirements when it tries to start', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const buildingFieldId = 25;

    const bind = { $village_id: villageId, $field_id: buildingFieldId };

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE
          tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND source_specifier = $field_id;
      `,
      bind,
    });

    database.exec({
      sql: `
        DELETE FROM building_fields
        WHERE
          village_id = $village_id
          AND field_id = $field_id;
      `,
      bind,
    });

    createBuildingPlaceholder(database, villageId, buildingFieldId, 'BARRACKS');
    insertScheduledBuildingUpgrade(database, {
      villageId,
      buildingId: 'BARRACKS',
      buildingFieldId,
      level: 1,
    });

    promoteNextScheduledBuildingUpgrade(createEvents, database, villageId);

    const result = database.selectObject({
      sql: `
        SELECT
          (SELECT COUNT(*)
           FROM events
           WHERE village_id = $village_id
             AND type = 'buildingLevelChange') AS active,
          (SELECT COUNT(*)
           FROM scheduled_building_upgrades
           WHERE village_id = $village_id) AS scheduled,
          (SELECT COUNT(*)
           FROM building_fields
           WHERE village_id = $village_id
             AND field_id = $field_id) AS placeholderFields;
      `,
      bind: {
        $village_id: villageId,
        $field_id: buildingFieldId,
      },
      schema: z.strictObject({
        active: z.number(),
        scheduled: z.number(),
        placeholderFields: z.number(),
      }),
    });

    expect(result).toStrictEqual({
      active: 0,
      scheduled: 0,
      placeholderFields: 0,
    });
  });

  test('starts a new building when its later levels are scheduled', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const buildingFieldId = 25;

    const bind = { $village_id: villageId, $field_id: buildingFieldId };

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE
          tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND source_specifier = $field_id;
      `,
      bind,
    });

    database.exec({
      sql: `
        DELETE FROM building_fields
        WHERE
          village_id = $village_id
          AND field_id = $field_id;
      `,
      bind,
    });

    setDeveloperSetting(database, 'isFreeBuildingConstructionEnabled', true);

    createBuildingPlaceholder(database, villageId, buildingFieldId, 'GRANARY');

    for (const level of [1, 2]) {
      insertScheduledBuildingUpgrade(database, {
        villageId,
        buildingId: 'GRANARY',
        buildingFieldId,
        level,
      });
    }

    promoteNextScheduledBuildingUpgrade(createEvents, database, villageId);

    const result = database.selectObject({
      sql: `
        SELECT
          CAST(JSON_EXTRACT(e.meta, '$.buildingFieldId') AS INTEGER) AS fieldId,
          JSON_EXTRACT(e.meta, '$.buildingId') AS buildingId,
          CAST(JSON_EXTRACT(e.meta, '$.previousLevel') AS INTEGER) AS previousLevel,
          CAST(JSON_EXTRACT(e.meta, '$.level') AS INTEGER) AS level,
          (SELECT COUNT(*)
           FROM scheduled_building_upgrades sbu
           WHERE sbu.village_id = $village_id
             AND sbu.building_field_id = $field_id
             AND sbu.level = 2) AS scheduledLevelTwo
        FROM events e
        WHERE e.village_id = $village_id
          AND e.type = 'buildingLevelChange';
      `,
      bind: {
        $village_id: villageId,
        $field_id: buildingFieldId,
      },
      schema: z.strictObject({
        fieldId: z.number(),
        buildingId: buildingIdSchema,
        previousLevel: z.number(),
        level: z.number(),
        scheduledLevelTwo: z.number(),
      }),
    });

    expect(result).toStrictEqual({
      fieldId: buildingFieldId,
      buildingId: 'GRANARY',
      previousLevel: 0,
      level: 1,
      scheduledLevelTwo: 1,
    });
  });

  test.each([0, -100])(
    'promotes an upgrade regardless of current wheat production (%i)',
    async (wheatProduction) => {
      using database = await prepareTestDatabase();
      const villageId = 1;
      const field = database.selectObject({
        sql: `
          SELECT bf.field_id AS fieldId, bf.level, bi.building AS buildingId
          FROM building_fields bf
          JOIN building_ids bi ON bi.id = bf.building_id
          WHERE bf.village_id = $village_id
            AND bf.field_id <= 18
          LIMIT 1;
        `,
        bind: { $village_id: villageId },
        schema: z.strictObject({
          fieldId: z.number(),
          level: z.number(),
          buildingId: buildingIdSchema,
        }),
      })!;

      database.exec({
        sql: `
          UPDATE effects
          SET value = $value
          WHERE tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
            AND effect_id = (
              SELECT id FROM effect_ids WHERE effect = 'wheatProduction'
            );
        `,
        bind: {
          $value: wheatProduction,
          $village_id: villageId,
        },
      });

      insertScheduledBuildingUpgrade(database, {
        villageId,
        buildingId: field.buildingId,
        buildingFieldId: field.fieldId,
        level: field.level + 1,
      });

      promoteNextScheduledBuildingUpgrade(createEvents, database, villageId);

      const counts = database.selectObject({
        sql: `
          SELECT
            (SELECT COUNT(*) FROM events
             WHERE village_id = $village_id
               AND type = 'buildingLevelChange') AS active,
            (SELECT COUNT(*) FROM scheduled_building_upgrades
             WHERE village_id = $village_id) AS scheduled;
        `,
        bind: { $village_id: villageId },
        schema: z.strictObject({
          active: z.number(),
          scheduled: z.number(),
        }),
      });

      expect(counts).toStrictEqual({ active: 1, scheduled: 0 });
    },
  );

  test('starts an offline-promoted upgrade at the predecessor completion time', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const predecessorResolvesAt = Date.now() - 60_000;
    const field = database.selectObject({
      sql: `
        SELECT bf.field_id AS fieldId, bf.level, bi.building AS buildingId
        FROM building_fields bf
        JOIN building_ids bi ON bi.id = bf.building_id
        WHERE bf.village_id = $village_id AND bf.field_id <= 18
        LIMIT 1;
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({
        fieldId: z.number(),
        level: z.number(),
        buildingId: buildingIdSchema,
      }),
    })!;

    insertScheduledBuildingUpgrade(database, {
      villageId,
      buildingId: field.buildingId,
      buildingFieldId: field.fieldId,
      level: field.level + 1,
    });

    promoteNextScheduledBuildingUpgrade(
      createEvents,
      database,
      villageId,
      predecessorResolvesAt,
    );

    expect(
      database.selectValue({
        sql: `
          SELECT starts_at
          FROM events
          WHERE village_id = $village_id AND type = 'buildingLevelChange';
        `,
        bind: { $village_id: villageId },
        schema: z.number(),
      }),
    ).toBe(predecessorResolvesAt);
  });
});
