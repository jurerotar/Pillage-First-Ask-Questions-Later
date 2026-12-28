import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
  setTestVillageResources,
} from '@pillage-first/api/testing';
import { ANIMAL_CAGE_ITEM_ID } from '@pillage-first/game-assets/utils/hunters-lodge';
import {
  createAnimalCageProductionEventMock,
  createBuildingConstructionEventMock,
  createGameEventMock,
} from '@pillage-first/mocks/event';
import type { Building } from '@pillage-first/types/models/building';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';
import { captureWorkerNotifications } from '../../../../utils/__tests__/worker-notifications';
import { createEvents } from '../../../../utils/create-event';
import {
  getHeroIdByPlayerId,
  getHeroInventoryAmount,
} from '../../../../utils/hero';
import { insertEvents } from '../../../../utils/insert-events';
import { getVillagePlayerId } from '../../../../utils/village';
import {
  resetSchedulerForTesting,
  scheduleNextEvent,
} from '../../scheduler/scheduler';
import { createSchedulerDataSource } from '../../scheduler/scheduler-data-source';
import { buildingConstructionResolver } from '../building-construction-resolver';

const selectEventTypes = (database: DbFacade) =>
  database.selectValues({
    sql: 'SELECT type FROM events ORDER BY id;',
    schema: z.string(),
  });

const selectFieldLevel = (
  database: DbFacade,
  villageId: number,
  fieldId: number,
) =>
  database.selectValue({
    sql: 'SELECT level FROM building_fields WHERE village_id = $village_id AND field_id = $field_id;',
    bind: { $village_id: villageId, $field_id: fieldId },
    schema: z.number(),
  });

describe('creation validation', () => {
  test('buildingConstruction - returns an error if building field is already occupied', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
    const occupiedBuildingFieldId = database.selectValue({
      sql: `
        SELECT field_id
        FROM
          building_fields
        WHERE
          village_id = $village_id
          AND level > 0
        LIMIT 1;
      `,
      bind: { $village_id: villageId },
      schema: z.number(),
    })!;

    expect(
      getCreationRules(
        database,
        createBuildingConstructionEventMock({
          villageId,
          buildingFieldId: occupiedBuildingFieldId,
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Building field is already occupied']);
  });

  test('buildingConstruction - returns no errors if building field is not occupied', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
    const buildingFieldId = database.selectValue({
      sql: `
        SELECT field_id
        FROM
          building_fields
        WHERE
          village_id = $village_id
        LIMIT 1;
      `,
      bind: { $village_id: villageId },
      schema: z.number(),
    })!;

    database.exec({
      sql: `
        UPDATE building_fields
        SET level = 0
        WHERE village_id = $village_id
          AND field_id = $field_id;
      `,
      bind: {
        $village_id: villageId,
        $field_id: buildingFieldId,
      },
    });

    expect(
      getCreationRules(
        database,
        createBuildingConstructionEventMock({
          villageId,
          buildingFieldId,
          buildingId: 'WAREHOUSE',
        }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('buildingConstruction - returns an error if building requirements are missing', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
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

    expect(
      getCreationRules(
        database,
        createBuildingConstructionEventMock({
          villageId,
          buildingFieldId,
          buildingId: 'BARRACKS',
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Building requirements are not met']);
  });

  test('isBuildingEvent - non-Romans return an error if building queue is full', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    // Set tribe to Teutons (not Romans)
    database.exec({
      sql: `
        UPDATE players
        SET tribe_id = (SELECT id FROM tribe_ids WHERE tribe = 'teutons')
        WHERE id = (SELECT player_id FROM villages WHERE id = $village_id)
      `,
      bind: { $village_id: villageId },
    });

    insertEvents(database, [
      createBuildingConstructionEventMock({
        villageId,
        buildingFieldId: 1, // resource field
        buildingId: 'WOODCUTTER',
      }),
    ]);

    expect(
      getCreationRules(
        database,
        createBuildingConstructionEventMock({
          villageId,
          buildingFieldId: 19, // village building
          buildingId: 'WAREHOUSE',
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Building construction queue is full']);

    expect(() =>
      createEvents<'buildingLevelChange'>(database, {
        type: 'buildingLevelChange',
        villageId,
        buildingFieldId: 19,
        buildingId: 'WAREHOUSE',
        previousLevel: 1,
        level: 2,
      }),
    ).toThrow('Building construction queue is full');
  });

  test('isBuildingEvent - Romans return no errors if one resource and one village building are in queue', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    // Set tribe to Romans
    database.exec({
      sql: `
        UPDATE players
        SET tribe_id = (SELECT id FROM tribe_ids WHERE tribe = 'romans')
        WHERE id = (SELECT player_id FROM villages WHERE id = $village_id)
      `,
      bind: { $village_id: villageId },
    });

    insertEvents(database, [
      createBuildingConstructionEventMock({
        villageId,
        buildingFieldId: 1, // resource field
        buildingId: 'WOODCUTTER',
      }),
    ]);

    expect(
      getCreationRules(
        database,
        createBuildingConstructionEventMock({
          villageId,
          buildingFieldId: 19, // village building
          buildingId: 'WAREHOUSE',
        }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('isBuildingEvent - Romans return an error if two resource field events are in queue', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    // Set tribe to Romans
    database.exec({
      sql: `
        UPDATE players
        SET tribe_id = (SELECT id FROM tribe_ids WHERE tribe = 'romans')
        WHERE id = (SELECT player_id FROM villages WHERE id = $village_id)
      `,
      bind: { $village_id: villageId },
    });

    insertEvents(database, [
      createBuildingConstructionEventMock({
        villageId,
        buildingFieldId: 1, // resource field
        buildingId: 'WOODCUTTER',
      }),
    ]);

    expect(
      getCreationRules(
        database,
        createBuildingConstructionEventMock({
          villageId,
          buildingFieldId: 2, // another resource field
          buildingId: 'WHEAT_FIELD',
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Building construction queue is full']);
  });
});

describe('event duration', () => {
  test('buildingConstruction - should return 0', async () => {
    using database = await prepareTestDatabase();

    const event = createGameEventMock('buildingConstruction');

    expect(getCreationRules(database, event).duration(Date.now())).toBe(0);
  });
});

describe('building construction', () => {
  test('should construct a building', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const buildingFieldId = 20;
    const buildingId: Building['id'] = 'MAIN_BUILDING';

    const mockEvent = createBuildingConstructionEventMock({
      id: 1,
      startsAt: 1000,
      duration: 500,
      villageId,
      buildingFieldId,
      buildingId,
      level: 0,
      previousLevel: 0,
    });

    buildingConstructionResolver.resolve(
      database,
      { ...mockEvent, id: 999 },
      createEvents,
    );

    const field = database.selectObject({
      sql: 'SELECT village_id, field_id, building_id, level FROM building_fields WHERE village_id = $village_id AND field_id = $field_id;',
      bind: { $village_id: villageId, $field_id: buildingFieldId },
      schema: z.strictObject({
        village_id: z.number(),
        field_id: z.number(),
        building_id: z.number(),
        level: z.number(),
      }),
    })!;

    expect(field).toBeDefined();

    // Check population change (population at level 0)
    const populationEffect = database.selectValue({
      sql: `
        SELECT value
        FROM
          effects
        WHERE
          tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'building')
          AND source_specifier = 0
          AND effect_id = (
            SELECT id
            FROM
              effect_ids
            WHERE
              effect = 'wheatProduction'
            );
      `,
      bind: { $village_id: villageId },
      schema: z.number(),
    })!;

    // Main Building level 0 population is 3
    expect(populationEffect).toBe(-3);
  });
});

describe('unaffordable construction', () => {
  const buildingFieldId = 25;
  const buildingId: Building['id'] = 'GRANARY';

  const setup = async (amount: number) => {
    const database = await prepareTestDatabase();
    const { id: villageId, tileId } = getTestVillage(database);

    database.exec({ sql: 'DELETE FROM events;' });
    database.exec({
      sql: `
        DELETE FROM building_fields
        WHERE
          village_id = $village_id
          AND (
            field_id = $field_id
            OR building_id = (SELECT id FROM building_ids WHERE building = $building_id)
          );
      `,
      bind: {
        $village_id: villageId,
        $field_id: buildingFieldId,
        $building_id: buildingId,
      },
    });
    setTestVillageResources(
      database,
      tileId,
      { wood: amount, clay: amount, iron: amount, wheat: amount },
      Date.now(),
    );

    return { database, villageId, tileId };
  };

  const requestConstruction = (database: DbFacade, villageId: number) =>
    createEvents<'buildingConstruction'>(database, {
      type: 'buildingConstruction',
      villageId,
      buildingFieldId,
      buildingId,
      level: 1,
      previousLevel: 0,
    });

  test('rejects the request without queueing anything', async () => {
    const { database: db, villageId } = await setup(10);
    using database = db;

    expect(() => requestConstruction(database, villageId)).toThrow(
      'Not enough resources',
    );
    expect(selectEventTypes(database)).toStrictEqual([]);
  });

  test('accepts the request when free building construction is enabled', async () => {
    const { database: db, villageId } = await setup(0);
    using database = db;

    database.exec({
      sql: 'UPDATE developer_settings SET is_free_building_construction_enabled = 1;',
    });

    requestConstruction(database, villageId);

    expect(selectEventTypes(database)).toStrictEqual(['buildingConstruction']);
  });

  test('still starts and charges an affordable construction', async () => {
    const { database: db, villageId, tileId } = await setup(700);
    using database = db;

    requestConstruction(database, villageId);
    try {
      scheduleNextEvent(createSchedulerDataSource(database));
    } finally {
      resetSchedulerForTesting();
    }

    expect(selectEventTypes(database)).toStrictEqual(['buildingLevelChange']);
    expect(selectFieldLevel(database, villageId, buildingFieldId)).toBe(0);
    expect(
      database.selectValue({
        sql: 'SELECT wood FROM resource_sites WHERE tile_id = $tile_id;',
        bind: { $tile_id: tileId },
        schema: z.number(),
      }),
    ).toBeLessThan(700);
  });

  test('reports a stuck construction cancellation and resolves later events', async () => {
    const { database: db, villageId } = await setup(10);
    using database = db;
    using notifications = captureWorkerNotifications();

    const heroId = getHeroIdByPlayerId(
      database,
      getVillagePlayerId(database, villageId),
    );

    const cageCount = () =>
      getHeroInventoryAmount(database, heroId, ANIMAL_CAGE_ITEM_ID);

    const initialCages = cageCount();
    const now = Date.now();

    insertEvents(database, [
      createBuildingConstructionEventMock({
        villageId,
        buildingFieldId,
        buildingId,
        startsAt: now - 2000,
        duration: 0,
      }),
      createAnimalCageProductionEventMock({
        villageId,
        startsAt: now - 1000,
        duration: 0,
      }),
    ]);

    try {
      scheduleNextEvent(createSchedulerDataSource(database));
    } finally {
      resetSchedulerForTesting();
    }

    expect(selectEventTypes(database)).toStrictEqual([]);
    expect(
      selectFieldLevel(database, villageId, buildingFieldId),
    ).toBeUndefined();
    expect(cageCount()).toBe(initialCages + 1);

    const reasonDetail = {
      type: 'missing-resources',
      missingResources: [70, 90, 60, 10],
    };

    const reports = database.selectValues({
      sql: `
        SELECT reason_detail_json
        FROM scheduled_construction_cancellation_reports
        WHERE village_id = $village_id AND field_id = $field_id;
      `,
      bind: { $village_id: villageId, $field_id: buildingFieldId },
      schema: z.string(),
    });

    expect(reports.map((detail) => JSON.parse(detail))).toStrictEqual([
      reasonDetail,
    ]);

    expect(notifications.postMessage).toHaveBeenCalledWith({
      eventKey: 'scheduled-building-construction:cancelled',
      villageId,
      buildingId,
      buildingFieldId,
      level: 1,
      reason: 'missing-resources',
      reasonDetail,
    });
  });
});
