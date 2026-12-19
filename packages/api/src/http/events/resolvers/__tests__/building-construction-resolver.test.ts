import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
} from '@pillage-first/api/testing';
import {
  createBuildingConstructionEventMock,
  createGameEventMock,
} from '@pillage-first/mocks/event';
import type { Building } from '@pillage-first/types/models/building';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { insertEvents } from '../../../../utils/insert-events';
import { buildingConstructionResolver } from '../building-construction-resolver';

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

describe('queue start time', () => {
  test('buildingConstruction - should return now', async () => {
    using database = await prepareTestDatabase();

    vi.useFakeTimers();

    const now = 9_999_999;

    vi.setSystemTime(new Date(now));

    const result = getCreationRules(
      database,
      createBuildingConstructionEventMock(),
    ).startTime();

    expect(result).toBe(now);

    vi.useRealTimers();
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
