import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  prepareTestDatabase,
  setTestVillageResources,
} from '@pillage-first/api/testing';
import {
  createBuildingConstructionEventMock,
  createBuildingDestructionEventMock,
  createBuildingLevelChangeEventMock,
} from '@pillage-first/mocks/event';
import {
  type Building,
  buildingIdSchema,
} from '@pillage-first/types/models/building';
import {
  createBuildingPlaceholder,
  removeBuildingPlaceholder,
} from '../../../../utils/buildings';
import { createEvents } from '../../../../utils/create-event';
import { insertScheduledBuildingUpgrade } from '../../../../utils/scheduled-building-upgrades';
import { buildingConstructionResolver } from '../building-construction-resolver';
import { buildingDestructionResolver } from '../building-destruction-resolver';
import { buildingLevelChangeResolver } from '../building-level-change-resolver';

describe('building resolvers', () => {
  describe.each([
    'WAREHOUSE',
    'GRANARY',
    'GREAT_WAREHOUSE',
    'GREAT_GRANARY',
  ] as const)('%s storage loss', (buildingId) => {
    test.each(['demolition', 'downgrade'] as const)(
      'persists the reduced resource limit after %s',
      async (change) => {
        using database = await prepareTestDatabase();

        const timestamp = 10_000;
        const { id: villageId, tileId } = createTestVillage(
          database,
          'Storage test',
          {
            resourceSite: { updatedAt: timestamp },
          },
        );
        const buildingFieldId = 20;

        createBuildingPlaceholder(
          database,
          villageId,
          buildingFieldId,
          buildingId,
        );

        const event = createBuildingLevelChangeEventMock({
          villageId,
          buildingFieldId,
          buildingId,
          previousLevel: 0,
          level: 10,
          resolvesAt: timestamp,
        });

        buildingLevelChangeResolver.resolve(database, event, createEvents);

        const isGranary = buildingId.endsWith('GRANARY');

        setTestVillageResources(
          database,
          tileId,
          {
            wood: isGranary ? 100 : 5000,
            clay: isGranary ? 100 : 5000,
            iron: isGranary ? 100 : 5000,
            wheat: isGranary ? 5000 : 100,
          },
          timestamp,
        );

        if (change === 'demolition') {
          buildingDestructionResolver.resolve(
            database,
            createBuildingDestructionEventMock({
              villageId,
              buildingFieldId,
              buildingId,
              previousLevel: 10,
              resolvesAt: timestamp,
            }),
            createEvents,
          );
        } else {
          buildingLevelChangeResolver.resolve(
            database,
            {
              ...event,
              previousLevel: 10,
              level: 1,
            },
            createEvents,
          );
        }

        const resources = database.selectObject({
          sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
          bind: { $tile_id: tileId },
          schema: z.strictObject({
            wood: z.number(),
            clay: z.number(),
            iron: z.number(),
            wheat: z.number(),
          }),
        })!;

        const reducedCapacity =
          change === 'demolition'
            ? 800
            : buildingId.startsWith('GREAT_')
              ? 3600
              : 1200;

        expect(resources).toEqual({
          wood: isGranary ? 100 : reducedCapacity,
          clay: isGranary ? 100 : reducedCapacity,
          iron: isGranary ? 100 : reducedCapacity,
          wheat: isGranary ? reducedCapacity : 100,
        });
      },
    );
  });

  test('removing a scheduled new-building placeholder removes its field and effects', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const buildingFieldId = 25;
    const buildingId: Building['id'] = 'CRANNY';
    const getPopulationEffect = () =>
      database.selectValue({
        sql: `
          SELECT value
          FROM effects
          WHERE tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
            AND source_specifier = 0
            AND effect_id = (
              SELECT id FROM effect_ids WHERE effect = 'wheatProduction'
            );
        `,
        bind: { $village_id: villageId },
        schema: z.number(),
      });

    const populationBefore = getPopulationEffect();

    createBuildingPlaceholder(database, villageId, buildingFieldId, buildingId);
    removeBuildingPlaceholder(database, villageId, buildingFieldId, buildingId);

    const fieldCount = database.selectValue({
      sql: `
        SELECT COUNT(*)
        FROM building_fields
        WHERE village_id = $village_id AND field_id = $building_field_id;
      `,
      bind: {
        $village_id: villageId,
        $building_field_id: buildingFieldId,
      },
      schema: z.number(),
    });

    const effectCount = database.selectValue({
      sql: `
        SELECT COUNT(*)
        FROM effects
        WHERE tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND source_specifier = $building_field_id
          AND source_id = (
            SELECT id FROM effect_source_ids WHERE source = 'building'
          );
      `,
      bind: {
        $village_id: villageId,
        $building_field_id: buildingFieldId,
      },
      schema: z.number(),
    });

    expect(fieldCount).toBe(0);
    expect(effectCount).toBe(0);
    expect(getPopulationEffect()).toBe(populationBefore);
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

  describe('building level change', () => {
    test('promotes the next scheduled upgrade after a completed level increase', async () => {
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

      const [completedField, scheduledField] = fields;

      insertScheduledBuildingUpgrade(database, {
        villageId,
        buildingId: scheduledField.buildingId,
        buildingFieldId: scheduledField.fieldId,
        level: scheduledField.level + 1,
      });

      buildingLevelChangeResolver.resolve(
        database,
        createBuildingLevelChangeEventMock({
          villageId,
          buildingId: completedField.buildingId,
          buildingFieldId: completedField.fieldId,
          previousLevel: completedField.level,
          level: completedField.level + 1,
        }),
        createEvents,
      );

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
        fieldId: scheduledField.fieldId,
        scheduled: 0,
      });
    });

    test('should change building level and update population', async () => {
      using database = await prepareTestDatabase();
      const villageId = 1;
      const buildingFieldId = 1;
      const buildingId: Building['id'] = 'WOODCUTTER';

      database.exec({
        sql: `
          INSERT OR IGNORE INTO
            building_fields (village_id, field_id, building_id, level)
          VALUES
            ($village_id, $field_id, (
              SELECT id
              FROM
                building_ids
              WHERE
                building = $buildingId
              ), 1);
        `,
        bind: {
          $village_id: villageId,
          $field_id: buildingFieldId,
          $buildingId: buildingId,
        },
      });

      // Set initial population effect to 0 for easier testing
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

      const mockEvent = createBuildingLevelChangeEventMock({
        id: 2,
        startsAt: 2000,
        duration: 500,
        villageId,
        buildingFieldId,
        buildingId,
        level: 2,
        previousLevel: 1,
      });

      buildingLevelChangeResolver.resolve(
        database,
        { ...mockEvent, id: 888 },
        createEvents,
      );

      const field = database.selectValue({
        sql: 'SELECT level FROM building_fields WHERE village_id = $village_id AND field_id = $field_id;',
        bind: { $village_id: villageId, $field_id: buildingFieldId },
        schema: z.number(),
      })!;

      expect(field).toBe(2);

      // Verify population change
      // Woodcutter level 1 total population: 1
      // Woodcutter level 2 total population: 2
      // Difference: 1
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

      expect(populationEffect).toBe(-1);
    });

    test('should update non-base building effects (e.g., barracksTrainingDuration)', async () => {
      using database = await prepareTestDatabase();
      const villageId = 1;
      const buildingFieldId = 19;
      const buildingId: Building['id'] = 'BARRACKS';

      // Construct Barracks at level 0 (initial state)
      buildingConstructionResolver.resolve(
        database,
        createBuildingConstructionEventMock({
          id: 10,
          startsAt: 1000,
          duration: 500,
          villageId,
          buildingFieldId,
          buildingId,
          level: 0,
          previousLevel: 0,
        }),
        createEvents,
      );

      // Verify level 0 effect value (should be 1)
      const effectValue0 = database.selectValue({
        sql: `
          SELECT value
          FROM
            effects
          WHERE
            tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
            AND source_specifier = $field_id
            AND effect_id = (
              SELECT id
              FROM
                effect_ids
              WHERE
                effect = 'barracksTrainingDuration'
              );
        `,
        bind: { $village_id: villageId, $field_id: buildingFieldId },
        schema: z.number(),
      });

      expect(effectValue0).toBe(1);

      // Level up to level 2 (valuesPerLevel[2] = 0.9091)
      buildingLevelChangeResolver.resolve(
        database,
        createBuildingLevelChangeEventMock({
          id: 11,
          startsAt: 2000,
          duration: 500,
          villageId,
          buildingFieldId,
          buildingId,
          level: 2,
          previousLevel: 1,
        }),
        createEvents,
      );

      // Verify level 2 effect value
      const effectValue2 = database.selectValue({
        sql: `
          SELECT value
          FROM
            effects
          WHERE
            tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
            AND source_specifier = $field_id
            AND effect_id = (
              SELECT id
              FROM
                effect_ids
              WHERE
                effect = 'barracksTrainingDuration'
              );
        `,
        bind: { $village_id: villageId, $field_id: buildingFieldId },
        schema: z.number(),
      });

      expect(effectValue2).toBeCloseTo(0.9091, 4);
    });

    test('should downgrade building level', async () => {
      using database = await prepareTestDatabase();
      const villageId = 1;
      const buildingFieldId = 1;
      const buildingId: Building['id'] = 'WOODCUTTER';

      database.exec({
        sql: 'UPDATE building_fields SET level = 3 WHERE village_id = $village_id AND field_id = $field_id;',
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

      const mockEvent = createBuildingLevelChangeEventMock({
        id: 3,
        startsAt: 3000,
        duration: 500,
        villageId,
        buildingFieldId,
        buildingId,
        level: 2,
        previousLevel: 3,
      });

      buildingLevelChangeResolver.resolve(database, mockEvent, createEvents);

      const field = database.selectValue({
        sql: 'SELECT level FROM building_fields WHERE village_id = $village_id AND field_id = $field_id;',
        bind: { $village_id: villageId, $field_id: buildingFieldId },
        schema: z.number(),
      })!;

      expect(field).toBe(2);

      // Verify population change
      // Woodcutter level 3 total population: 3
      // Woodcutter level 2 total population: 2
      // Difference: -1
      // value = 0 - (-1) = 1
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

      expect(populationEffect).toBe(1);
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
});
