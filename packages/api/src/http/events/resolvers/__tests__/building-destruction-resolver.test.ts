import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
} from '@pillage-first/api/testing';
import { calculateBuildingDestructionDuration } from '@pillage-first/game-assets/utils/buildings';
import {
  createBuildingDestructionEventMock,
  createBuildingLevelChangeEventMock,
} from '@pillage-first/mocks/event';
import type { Building } from '@pillage-first/types/models/building';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { insertEvents } from '../../../../utils/insert-events';
import { buildingDestructionResolver } from '../building-destruction-resolver';

describe('creation validation', () => {
  test('isBuildingDestructionEvent - returns an error if a building downgrade event is already in queue', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    database.exec({
      sql: `
        UPDATE building_fields
        SET level = 10
        WHERE village_id = $village_id AND field_id = 38;
      `,
      bind: { $village_id: villageId },
    });

    insertEvents(database, [
      createBuildingLevelChangeEventMock({
        villageId,
        previousLevel: 2,
        level: 1,
      }),
    ]);

    expect(
      getCreationRules(
        database,
        createBuildingDestructionEventMock({
          villageId,
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Main building is busy']);
  });

  test('isBuildingDestructionEvent - returns an error if building destruction is already in progress', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    database.exec({
      sql: `
        UPDATE building_fields
        SET level = 10
        WHERE village_id = $village_id AND field_id = 38;
      `,
      bind: { $village_id: villageId },
    });

    insertEvents(database, [
      createBuildingDestructionEventMock({
        villageId,
        previousLevel: 10,
        level: 0,
      }),
    ]);

    expect(
      getCreationRules(
        database,
        createBuildingDestructionEventMock({
          villageId,
          previousLevel: 9,
          level: 0,
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Main building is busy']);
  });
});

describe('event duration', () => {
  test('buildingDestruction - should return duration based on level and server speed', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    database.exec({
      sql: 'UPDATE servers SET speed = $speed',
      bind: { $speed: 2 },
    });

    const event = createBuildingDestructionEventMock({
      villageId,
      previousLevel: 6,
    });

    const expectedDuration = calculateBuildingDestructionDuration(6, 2);

    expect(getCreationRules(database, event).duration(Date.now())).toBe(
      expectedDuration,
    );
  });
});

describe('building destruction', () => {
  test('should demolish a building', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const buildingFieldId = 19;
    const buildingId: Building['id'] = 'BARRACKS';

    // Seed a building to demolish
    database.exec({
      sql: `
        INSERT INTO
          building_fields (village_id, field_id, building_id, level)
        VALUES
          ($village_id, $field_id, (
            SELECT id
            FROM
              building_ids
            WHERE
              building = $buildingId
            ), 5);
      `,
      bind: {
        $village_id: villageId,
        $field_id: buildingFieldId,
        $buildingId: buildingId,
      },
    });

    // Set initial population effect to 0
    database.exec({
      sql: `
        UPDATE effects
        SET
          value = 0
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
    });

    const mockEvent = createBuildingDestructionEventMock({
      id: 4,
      startsAt: 4000,
      duration: 500,
      villageId,
      buildingFieldId,
      buildingId,
      previousLevel: 5,
    });

    buildingDestructionResolver.resolve(database, mockEvent, createEvents);

    const field = database.selectObject({
      sql: 'SELECT village_id, field_id, building_id, level FROM building_fields WHERE village_id = $village_id AND field_id = $field_id;',
      bind: { $village_id: villageId, $field_id: buildingFieldId },
      schema: z.strictObject({
        village_id: z.number(),
        field_id: z.number(),
        building_id: z.number(),
        level: z.number(),
      }),
    });

    expect(field).toBeUndefined();

    // Verify population change
    // Barracks level 5 total population: 12
    // For fully destroyable buildings, it subtracts the whole population.
    // value = 0 - (-12) = 12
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

    expect(populationEffect).toBe(12);
  });

  test('should reset a non-destroyable building to level 0', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const buildingFieldId = 1; // Woodcutter (specialFieldIds includes 1)
    const buildingId: Building['id'] = 'WOODCUTTER';

    database.exec({
      sql: 'UPDATE building_fields SET level = 10 WHERE village_id = $village_id AND field_id = $field_id;',
      bind: { $village_id: villageId, $field_id: buildingFieldId },
    });

    // Set initial population effect to 0
    database.exec({
      sql: `
        UPDATE effects
        SET
          value = 0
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
    });

    const mockEvent = createBuildingDestructionEventMock({
      id: 5,
      startsAt: 5000,
      duration: 500,
      villageId,
      buildingFieldId,
      buildingId,
      previousLevel: 10,
    });

    buildingDestructionResolver.resolve(database, mockEvent, createEvents);

    const field = database.selectValue({
      sql: 'SELECT level FROM building_fields WHERE village_id = $village_id AND field_id = $field_id;',
      bind: { $village_id: villageId, $field_id: buildingFieldId },
      schema: z.number(),
    })!;

    expect(field).toBe(0);

    // Verify population change
    // Woodcutter level 10 total population: 16
    // Woodcutter level 0 total population: 0
    // value = 0 - (-16 + 0) = 16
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

    expect(populationEffect).toBe(16);
  });
});
