import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
  setTestDeveloperSetting,
} from '@pillage-first/api/testing';
import { getBuildingDefinition } from '@pillage-first/game-assets/utils/buildings';
import {
  createBuildingConstructionEventMock,
  createBuildingDestructionEventMock,
  createBuildingLevelChangeEventMock,
} from '@pillage-first/mocks/event';
import {
  type Building,
  buildingIdSchema,
} from '@pillage-first/types/models/building';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { insertEvents } from '../../../../utils/insert-events';
import { insertScheduledBuildingUpgrade } from '../../../../utils/scheduled-building-upgrades';
import { buildingConstructionResolver } from '../building-construction-resolver';
import { buildingLevelChangeResolver } from '../building-level-change-resolver';

describe('creation validation', () => {
  test('buildingLevelChange - returns an error if target level exceeds max level', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
    const { maxLevel } = getBuildingDefinition('MAIN_BUILDING');

    expect(
      getCreationRules(
        database,
        createBuildingLevelChangeEventMock({
          villageId,
          buildingId: 'MAIN_BUILDING',
          level: maxLevel + 1,
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Building level cannot exceed max level']);
  });

  test('buildingConstruction - returns an error if target level exceeds max level', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
    const { maxLevel } = getBuildingDefinition('MAIN_BUILDING');

    expect(
      getCreationRules(
        database,
        createBuildingLevelChangeEventMock({
          villageId,
          buildingId: 'MAIN_BUILDING',
          level: maxLevel + 1,
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Building level cannot exceed max level']);
  });

  test('buildingLevelChange - should not check construction requirements for level ups', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
    const buildingFieldId = 25;

    database.exec({
      sql: `
        INSERT OR REPLACE INTO building_fields (
          village_id,
          field_id,
          building_id,
          level
        )
        VALUES (
          $village_id,
          $field_id,
          (SELECT id FROM building_ids WHERE building = 'BARRACKS'),
          1
        );
      `,
      bind: {
        $village_id: villageId,
        $field_id: buildingFieldId,
      },
    });

    expect(
      getCreationRules(
        database,
        createBuildingLevelChangeEventMock({
          villageId,
          buildingFieldId,
          buildingId: 'BARRACKS',
          previousLevel: 1,
          level: 2,
        }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('buildingLevelChange - does not require positive wheat production', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
    const buildingFieldId = database.selectValue({
      sql: `
        SELECT bf.field_id
        FROM
          building_fields bf
            JOIN building_ids bi ON bi.id = bf.building_id
        WHERE
          bf.village_id = $village_id
          AND bi.building = 'WHEAT_FIELD'
        LIMIT 1;
      `,
      bind: { $village_id: villageId },
      schema: z.number(),
    })!;

    database.exec({
      sql: `
        UPDATE effects
        SET value = -100000
        WHERE
          tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND effect_id = (
            SELECT id FROM effect_ids WHERE effect = 'wheatProduction'
          )
          AND source_id = (
            SELECT id FROM effect_source_ids WHERE source = 'building'
          )
          AND source_specifier = 0;
      `,
      bind: { $village_id: villageId },
    });

    expect(
      getCreationRules(
        database,
        createBuildingLevelChangeEventMock({
          villageId,
          buildingFieldId,
          buildingId: 'WHEAT_FIELD',
          previousLevel: 5,
          level: 6,
        }),
      ).validate(Date.now()),
    ).toStrictEqual([]);

    expect(
      getCreationRules(
        database,
        createBuildingLevelChangeEventMock({ villageId }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('isBuildingEvent - Romans return an error if two village building events are in queue', async () => {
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
        buildingFieldId: 19, // village building
        buildingId: 'WAREHOUSE',
      }),
    ]);

    expect(
      getCreationRules(
        database,
        createBuildingLevelChangeEventMock({
          villageId,
          buildingFieldId: 20, // another village building
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Building construction queue is full']);
  });

  test('isBuildingEvent - returns no errors if only downgrade event is in queue', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    // Set tribe to Teutons (not Romans) so queue is shared
    database.exec({
      sql: `
        UPDATE players
        SET tribe_id = (SELECT id FROM tribe_ids WHERE tribe = 'teutons')
        WHERE id = (SELECT player_id FROM villages WHERE id = $village_id)
      `,
      bind: { $village_id: villageId },
    });

    insertEvents(database, [
      createBuildingLevelChangeEventMock({
        villageId,
        buildingFieldId: 19,
        previousLevel: 2,
        level: 1,
      }),
    ]);

    expect(
      getCreationRules(
        database,
        createBuildingLevelChangeEventMock({
          villageId,
          buildingFieldId: 20,
        }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('isBuildingEvent - returns no errors if only buildingDestruction event is in queue', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    insertEvents(database, [
      createBuildingDestructionEventMock({
        villageId,
      }),
    ]);

    expect(
      getCreationRules(
        database,
        createBuildingLevelChangeEventMock({
          villageId,
          buildingFieldId: 20,
        }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('isBuildingDowngradeEvent - returns an error if main building level is lower than 10', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    database.exec({
      sql: `
        UPDATE building_fields
        SET level = 9
        WHERE village_id = $village_id
        AND building_id = (SELECT id FROM building_ids WHERE building = 'MAIN_BUILDING')
      `,
      bind: { $village_id: villageId },
    });

    expect(
      getCreationRules(
        database,
        createBuildingLevelChangeEventMock({
          villageId,
          previousLevel: 2,
          level: 1,
        }),
      ).validate(Date.now()),
    ).toStrictEqual([
      'Main building level 10 is required to downgrade buildings',
    ]);
  });

  test('isBuildingDowngradeEvent - returns no errors if main building level is at least 10', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    database.exec({
      sql: `
        UPDATE building_fields
        SET level = 10
        WHERE village_id = $village_id
        AND building_id = (SELECT id FROM building_ids WHERE building = 'MAIN_BUILDING')
      `,
      bind: { $village_id: villageId },
    });

    expect(
      getCreationRules(
        database,
        createBuildingLevelChangeEventMock({
          villageId,
          previousLevel: 2,
          level: 1,
        }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('isBuildingDowngradeEvent - returns an error if another downgrade event is already in queue', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    database.exec({
      sql: `
        UPDATE building_fields
        SET level = 10
        WHERE village_id = $village_id
        AND building_id = (SELECT id FROM building_ids WHERE building = 'MAIN_BUILDING')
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
        createBuildingLevelChangeEventMock({
          villageId,
          previousLevel: 3,
          level: 2,
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Main building is busy']);
  });

  test('isBuildingDowngradeEvent - returns an error if a building destruction event is already in queue', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    database.exec({
      sql: `
        UPDATE building_fields
        SET level = 10
        WHERE village_id = $village_id
        AND building_id = (SELECT id FROM building_ids WHERE building = 'MAIN_BUILDING')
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
        createBuildingLevelChangeEventMock({
          villageId,
          previousLevel: 2,
          level: 1,
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Main building is busy']);
  });
});

describe('creation cost', () => {
  test('buildingLevelUp - should return zero cost if free building construction enabled', async () => {
    using database = await prepareTestDatabase();

    setTestDeveloperSetting(
      database,
      'is_free_building_construction_enabled',
      1,
    );

    const event = createBuildingLevelChangeEventMock();

    const result = getCreationRules(database, event).cost();

    expect(result).toStrictEqual([0, 0, 0, 0]);
  });

  test('buildingLevelUp - should return non-zero cost if free building construction disabled', async () => {
    using database = await prepareTestDatabase();

    setTestDeveloperSetting(
      database,
      'is_free_building_construction_enabled',
      0,
    );

    const event = createBuildingLevelChangeEventMock();

    const result = getCreationRules(database, event).cost();

    expect(result).toHaveLength(4);

    expect(result.some((v) => v > 0)).toBe(true);
  });
});

describe('event duration', () => {
  test('buildingLevelUp - should return 0 if instant construction enabled', async () => {
    using database = await prepareTestDatabase();

    setTestDeveloperSetting(
      database,
      'is_instant_building_construction_enabled',
      1,
    );

    const event = createBuildingLevelChangeEventMock({
      villageId: getTestVillage(database).id,
    });

    expect(getCreationRules(database, event).duration(Date.now())).toBe(0);
  });

  test('buildingLevelUp - should apply effects and return a positive duration', async () => {
    using database = await prepareTestDatabase();

    setTestDeveloperSetting(
      database,
      'is_instant_building_construction_enabled',
      0,
    );

    const event = createBuildingLevelChangeEventMock({
      villageId: getTestVillage(database).id,
    });

    const result = getCreationRules(database, event).duration(Date.now());

    expect(result).toBeGreaterThan(0);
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

describe('quest completion on building level up', () => {
  test('should complete building quest when level increases to required level', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const buildingFieldId = 1;
    const buildingId: Building['id'] = 'WOODCUTTER';
    const requiredLevel = 1;
    const questId = `oneOf-${buildingId}-${requiredLevel}`;

    // 1. Ensure the quest exists and is NOT completed
    database.exec({
      sql: `
        INSERT OR IGNORE INTO quests (player_id, quest_id, village_id, completed_at)
        VALUES (1, $quest_id, $village_id, NULL)
      `,
      bind: {
        $quest_id: questId,
        $village_id: villageId,
      },
    });

    // 2. Initial state: quest should not be completed
    const initialQuest = database.selectValue({
      sql: 'SELECT completed_at FROM quests WHERE quest_id = $quest_id AND village_id = $village_id',
      bind: { $quest_id: questId, $village_id: villageId },
      schema: z.number().nullable(),
    })!;

    expect(initialQuest).toBe(null);

    // 3. Trigger level change to level 1
    const mockEvent = createBuildingLevelChangeEventMock({
      id: 1,
      startsAt: 1000,
      duration: 500,
      villageId,
      buildingFieldId,
      buildingId,
      level: requiredLevel,
      previousLevel: 0,
    });

    buildingLevelChangeResolver.resolve(database, mockEvent, createEvents);

    // 4. Check if quest is completed
    const finalQuest = database.selectValue({
      sql: 'SELECT completed_at FROM quests WHERE quest_id = $quest_id AND village_id = $village_id',
      bind: { $quest_id: questId, $village_id: villageId },
      schema: z.number().nullable(),
    })!;

    expect(finalQuest).not.toBe(null);

    expect(finalQuest).toBe(1500);
  });

  test('should complete "every" building quest when all buildings reach required level', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const buildingId: Building['id'] = 'WOODCUTTER';
    const requiredLevel = 1;
    const questId = `every-${buildingId}-${requiredLevel}`;

    // 1. Set ALL woodcutters to level 1, except one to level 0
    database.exec({
      sql: `
        UPDATE building_fields
        SET level = 1
        WHERE village_id = $village_id
          AND building_id = (SELECT id FROM building_ids WHERE building = $building_id)
      `,
      bind: {
        $village_id: villageId,
        $building_id: buildingId,
      },
    });

    database.exec({
      sql: `
        UPDATE building_fields
        SET level = 0
        WHERE village_id = $village_id
          AND field_id = 2
          AND building_id = (SELECT id FROM building_ids WHERE building = $building_id)
      `,
      bind: {
        $village_id: villageId,
        $building_id: buildingId,
      },
    });

    // 2. Ensure the "every" quest exists and is NOT completed
    database.exec({
      sql: `
        INSERT OR IGNORE INTO quests (player_id, quest_id, village_id, completed_at)
        VALUES (1, $quest_id, $village_id, NULL)
      `,
      bind: {
        $quest_id: questId,
        $village_id: villageId,
      },
    });

    // 3. Initial state: quest should not be completed because field 2 is still level 0
    const initialQuest = database.selectValue({
      sql: 'SELECT completed_at FROM quests WHERE quest_id = $quest_id AND village_id = $village_id',
      bind: { $quest_id: questId, $village_id: villageId },
      schema: z.number().nullable(),
    })!;

    expect(initialQuest).toBe(null);

    // 4. Trigger level change for field 2 to level 1
    const mockEvent = createBuildingLevelChangeEventMock({
      id: 2,
      startsAt: 2000,
      duration: 500,
      villageId,
      buildingFieldId: 2,
      buildingId,
      level: 1,
      previousLevel: 0,
    });

    buildingLevelChangeResolver.resolve(database, mockEvent, createEvents);

    // 5. Check if quest is completed
    const finalQuest = database.selectValue({
      sql: 'SELECT completed_at FROM quests WHERE quest_id = $quest_id AND village_id = $village_id',
      bind: { $quest_id: questId, $village_id: villageId },
      schema: z.number().nullable(),
    })!;

    expect(finalQuest).not.toBe(null);

    expect(finalQuest).toBe(2500);
  });
});
