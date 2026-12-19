import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  getTestVillage,
  prepareTestDatabase,
  setTestBuildingLevel,
  setTestDeveloperSetting,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { createUnitImprovementEventMock } from '@pillage-first/mocks/event';
import {
  reportOutcomeSchema,
  reportTypeSchema,
} from '@pillage-first/types/models/report';
import { type Unit, unitIdSchema } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { insertEvents } from '../../../../utils/insert-events';
import { unitImprovementResolver } from '../unit-improvement-resolver';

describe('creation validation', () => {
  test('unitImprovement - returns an error if smithy is busy', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    database.exec({
      sql: `
        UPDATE building_fields
        SET
          building_id = (SELECT id FROM building_ids WHERE building = 'SMITHY'),
          level = 1
        WHERE
          village_id = $village_id
          AND field_id = (
            SELECT field_id
            FROM building_fields
            WHERE village_id = $village_id
            LIMIT 1
          );
      `,
      bind: { $village_id: villageId },
    });

    const startsAt = 1000;
    const duration = 500;

    insertEvents(database, [
      createUnitImprovementEventMock({
        id: 99_001,
        villageId,
        startsAt,
        duration,
      }),
    ]);

    expect(
      getCreationRules(
        database,
        createUnitImprovementEventMock({
          villageId,
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Smithy is busy']);
  });

  test('unitImprovement - returns no errors if smithy is idle', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    database.exec({
      sql: `
        UPDATE building_fields
        SET
          building_id = (SELECT id FROM building_ids WHERE building = 'SMITHY'),
          level = 1
        WHERE
          village_id = $village_id
          AND field_id = (
            SELECT field_id
            FROM building_fields
            WHERE village_id = $village_id
            LIMIT 1
          );
      `,
      bind: { $village_id: villageId },
    });

    expect(
      getCreationRules(
        database,
        createUnitImprovementEventMock({
          villageId,
          unitId: 'PHALANX',
        }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('unitImprovement - rejects skipped levels and units without an improvement record', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    setTestBuildingLevel(database, villageId, 'SMITHY', 20);

    const queue = (unitId: 'PHALANX' | 'LEGIONNAIRE', level: number) =>
      createEvents<'unitImprovement'>(database, {
        type: 'unitImprovement',
        villageId,
        unitId,
        level,
      });

    expect(() => queue('PHALANX', 2)).toThrow('Invalid unit upgrade level');

    expect(() => queue('LEGIONNAIRE', 1)).toThrow('Unit cannot be improved');
  });

  test('unitImprovement - counts pending levels across villages of the same player', async () => {
    using database = await prepareTestDatabase();

    const { id: first } = getTestVillage(database);
    const { id: second } = createTestVillage(database, 'Second smithy');

    setTestBuildingLevel(database, second, 'SMITHY', 3);

    insertEvents(database, [
      createUnitImprovementEventMock({
        villageId: first,
        unitId: 'PHALANX',
        level: 1,
      }),
    ]);

    const validate = (level: number) =>
      getCreationRules(
        database,
        createUnitImprovementEventMock({
          villageId: second,
          unitId: 'PHALANX',
          level,
        }),
      ).validate(Date.now());

    expect(validate(1)).toStrictEqual(['Invalid unit upgrade level']);

    expect(validate(2)).toStrictEqual([]);

    expect(validate(3)).toStrictEqual(['Invalid unit upgrade level']);
  });

  test('unitImprovement - another player’s queue does not affect validation or start time', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
    const otherVillageId = database.selectValue({
      sql: 'SELECT id FROM villages WHERE player_id != $player_id LIMIT 1;',
      bind: { $player_id: PLAYER_ID },
      schema: villageSchema.shape.id,
    })!;
    const now = Date.now();
    using _clock = vi.spyOn(Date, 'now').mockReturnValue(now);

    setTestBuildingLevel(database, villageId, 'SMITHY', 1);
    insertEvents(database, [
      createUnitImprovementEventMock({
        villageId: otherVillageId,
        unitId: 'PHALANX',
        duration: 60_000,
      }),
    ]);

    const rules = getCreationRules(
      database,
      createUnitImprovementEventMock({ villageId, unitId: 'PHALANX' }),
    );

    expect(rules.validate(now)).toStrictEqual([]);

    expect(rules.startTime()).toBe(now);
  });

  test('unitImprovement - should throw if target level exceeds 20', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    expect(() =>
      createEvents<'unitImprovement'>(database, {
        type: 'unitImprovement',
        villageId,
        unitId: 'PHALANX',
        level: 21,
      }),
    ).toThrow(z.ZodError);
  });

  test('unitImprovement - returns an error if smithy level is lower than requested upgrade level', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    database.exec({
      sql: `
        UPDATE building_fields
        SET
          building_id = (SELECT id FROM building_ids WHERE building = 'SMITHY'),
          level = 1
        WHERE
          village_id = $village_id
          AND field_id = (
            SELECT field_id
            FROM building_fields
            WHERE village_id = $village_id
            LIMIT 1
          );
      `,
      bind: { $village_id: villageId },
    });

    expect(
      getCreationRules(
        database,
        createUnitImprovementEventMock({
          villageId,
          level: 2,
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Smithy level is too low for this unit upgrade']);
  });
});

describe('creation cost', () => {
  test('unitImprovement - should return zero cost if free unit improvement enabled', async () => {
    using database = await prepareTestDatabase();

    setTestDeveloperSetting(database, 'is_free_unit_improvement_enabled', 1);

    const event = createUnitImprovementEventMock();

    expect(getCreationRules(database, event).cost()).toStrictEqual([
      0, 0, 0, 0,
    ]);
  });
});

describe('event duration', () => {
  test('unitImprovement - should return 0 if instant improvement enabled', async () => {
    using database = await prepareTestDatabase();

    setTestDeveloperSetting(database, 'is_instant_unit_improvement_enabled', 1);

    const event = createUnitImprovementEventMock({
      villageId: getTestVillage(database).id,
    });

    expect(getCreationRules(database, event).duration(Date.now())).toBe(0);
  });

  test('unitImprovement - should apply effects and return a positive duration', async () => {
    using database = await prepareTestDatabase();

    setTestDeveloperSetting(database, 'is_instant_unit_improvement_enabled', 0);

    const event = createUnitImprovementEventMock({
      villageId: getTestVillage(database).id,
    });

    const result = getCreationRules(database, event).duration(Date.now());

    expect(result).toBeGreaterThan(0);
  });
});

describe('queue start time', () => {
  test('unitImprovement - should return last resolves_at or now', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    const startsAt = 2000;
    const duration = 500;

    insertEvents(database, [
      createUnitImprovementEventMock({
        id: 88_001,
        villageId,
        startsAt,
        duration,
      }),
    ]);

    const startTime = getCreationRules(
      database,
      createUnitImprovementEventMock({ villageId }),
    ).startTime();

    expect(startTime).toBe(2500);
  });
});

describe('unit improvement', () => {
  test('only improves the unit for the village owner', async () => {
    using database = await prepareTestDatabase();

    const owner = database.selectValue({
      sql: 'SELECT player_id FROM villages WHERE id = 1;',
      schema: villageSchema.shape.playerId,
    })!;

    const other = database.selectValue({
      sql: 'SELECT id FROM players WHERE id != $owner LIMIT 1;',
      bind: { $owner: owner },
      schema: z.number(),
    })!;

    for (const playerId of [owner, other]) {
      database.exec({
        sql: "INSERT OR REPLACE INTO unit_improvements (player_id, unit_id, level) VALUES ($player, (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'), 0);",
        bind: { $player: playerId },
      });
    }

    unitImprovementResolver.resolve(
      database,
      createUnitImprovementEventMock({
        villageId: 1,
        unitId: 'LEGIONNAIRE',
        level: 2,
      }),
      createEvents,
    );

    for (const playerId of [owner, other]) {
      expect(
        database.selectValue({
          sql: "SELECT level FROM unit_improvements WHERE player_id = $player AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE');",
          bind: { $player: playerId },
          schema: z.number(),
        }),
      ).toBe(playerId === owner ? 2 : 0);
    }
  });

  test('should increase unit improvement level', async () => {
    using database = await prepareTestDatabase();

    const unitId: Unit['id'] = 'LEGIONNAIRE';
    const villageId = 1;

    // Get player_id from village
    const playerId = database.selectValue({
      sql: 'SELECT player_id AS playerId FROM villages WHERE id = $village_id;',
      bind: { $village_id: villageId },
      schema: villageSchema.shape.playerId,
    })!;

    // Ensure a row exists for unitId
    database.exec({
      sql: 'INSERT INTO unit_improvements (unit_id, level, player_id) VALUES ((SELECT id FROM unit_ids WHERE unit = $unit_id), 0, $player_id) ON CONFLICT DO NOTHING;',
      bind: { $unit_id: unitId, $player_id: playerId },
    });

    const mockEvent = createUnitImprovementEventMock({
      id: 2,
      startsAt: 1000,
      duration: 500,
      villageId,
      unitId,
      level: 1,
    });

    unitImprovementResolver.resolve(
      database,
      { ...mockEvent, id: 999 },
      createEvents,
    );

    const improvement = database.selectValue({
      sql: 'SELECT level FROM unit_improvements WHERE unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id);',
      bind: { $unit_id: unitId },
      schema: z.number(),
    })!;

    expect(improvement).toBeGreaterThanOrEqual(1);

    const report = database.selectObject({
      sql: `
        SELECT r.village_id, uir.village_id AS detail_village_id,
          r.timestamp, rti.report_type, roi.report_outcome, ui.unit AS unit_id,
          uir.level
        FROM reports r
        JOIN report_type_ids rti ON rti.id = r.type_id
        JOIN report_outcome_ids roi ON roi.id = r.report_outcome_id
        JOIN unit_improvement_reports uir ON uir.report_id = r.id
        JOIN unit_ids ui ON ui.id = uir.unit_id
        WHERE rti.report_type = 'unitImprovement'
        ORDER BY r.id DESC
        LIMIT 1;
      `,
      schema: z.strictObject({
        village_id: z.number(),
        detail_village_id: z.number(),
        timestamp: z.number(),
        report_type: reportTypeSchema,
        report_outcome: reportOutcomeSchema,
        unit_id: unitIdSchema,
        level: z.number(),
      }),
    })!;

    expect(report).toStrictEqual({
      village_id: villageId,
      detail_village_id: villageId,
      timestamp: mockEvent.resolvesAt,
      report_type: 'unitImprovement',
      report_outcome: 'unitImproved',
      unit_id: unitId,
      level: mockEvent.level,
    });
  });
});
