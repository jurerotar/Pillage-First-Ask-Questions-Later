import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
  setTestBuildingLevel,
} from '@pillage-first/api/testing';
import { createUnitResearchEventMock } from '@pillage-first/mocks/event';
import {
  reportOutcomeSchema,
  reportTypeSchema,
} from '@pillage-first/types/models/report';
import { type Unit, unitIdSchema } from '@pillage-first/types/models/unit';
import { setDeveloperSetting } from '../../../../cache/developer-settings-cache';
import { selectVillageResearchedUnitsQuery } from '../../../../queries/unit-queries';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { insertEvents } from '../../../../utils/insert-events';
import { unitResearchResolver } from '../unit-research-resolver';

describe('creation validation', () => {
  test('unitResearch - returns an error if academy is busy', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    const startsAt = 2000;
    const duration = 500;

    insertEvents(database, [
      createUnitResearchEventMock({
        id: 99_101,
        villageId,
        unitId: 'PHALANX',
        startsAt,
        duration,
      }),
    ]);

    expect(
      getCreationRules(
        database,
        createUnitResearchEventMock({
          villageId,
          unitId: 'PHALANX',
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Academy is busy']);
  });

  test('unitResearch - returns an error if unit is already researched', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    database.exec({
      sql: `
        INSERT INTO unit_research (village_id, unit_id)
        VALUES
          ($village_id, (SELECT id FROM unit_ids WHERE unit = $unit))
      `,
      bind: { $village_id: villageId, $unit: 'PHALANX' },
    });

    expect(
      getCreationRules(
        database,
        createUnitResearchEventMock({
          villageId,
          unitId: 'PHALANX',
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Unit is already researched']);
  });

  test('unitResearch - returns no errors if academy idle and unit not researched', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    database.exec({
      sql: `
        DELETE FROM unit_research
        WHERE
          village_id = $village_id
          AND unit_id = (SELECT id FROM unit_ids WHERE unit = $unit)
      `,
      bind: { $village_id: villageId, $unit: 'PHALANX' },
    });

    expect(
      getCreationRules(
        database,
        createUnitResearchEventMock({
          villageId,
          unitId: 'PHALANX',
        }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('unitResearch - returns an error if unit does not belong to village tribe', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    expect(
      getCreationRules(
        database,
        createUnitResearchEventMock({
          villageId,
          unitId: 'LEGIONNAIRE',
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Unit does not belong to village tribe']);
  });

  test.each([
    [2, ['Unit research requirements are not met']],
    [3, []],
  ] as const)(
    'validates Swordsman research at Academy level %i',
    async (level, expectedErrors) => {
      using database = await prepareTestDatabase();

      const { id: villageId } = getTestVillage(database);
      setTestBuildingLevel(database, villageId, 'ACADEMY', level);

      const event = createUnitResearchEventMock({
        villageId,
        unitId: 'SWORDSMAN',
      });

      expect(
        getCreationRules(database, event).validate(Date.now()),
      ).toStrictEqual(expectedErrors);
    },
  );
});

describe('creation cost', () => {
  test('unitResearch - should return zero cost if free unit research enabled', async () => {
    using database = await prepareTestDatabase();

    setDeveloperSetting(database, 'isFreeUnitResearchEnabled', true);

    const event = createUnitResearchEventMock();

    expect(getCreationRules(database, event).cost()).toStrictEqual([
      0, 0, 0, 0,
    ]);
  });
});

describe('event duration', () => {
  test('unitResearch - should return 0 if instant research enabled', async () => {
    using database = await prepareTestDatabase();

    setDeveloperSetting(database, 'isInstantUnitResearchEnabled', true);

    const event = createUnitResearchEventMock({
      villageId: getTestVillage(database).id,
    });

    expect(getCreationRules(database, event).duration(Date.now())).toBe(0);
  });

  test('unitResearch - should apply effects and return a positive duration', async () => {
    using database = await prepareTestDatabase();

    setDeveloperSetting(database, 'isInstantUnitResearchEnabled', false);

    const event = createUnitResearchEventMock({
      villageId: getTestVillage(database).id,
    });

    const result = getCreationRules(database, event).duration(Date.now());

    expect(result).toBeGreaterThan(0);
  });
});

describe('unit research', () => {
  test('should insert unit research record', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const unitId: Unit['id'] = 'LEGIONNAIRE';

    const mockEvent = createUnitResearchEventMock({
      id: 1,
      startsAt: 1000,
      duration: 500,
      villageId,
      unitId,
    });

    unitResearchResolver.resolve(database, mockEvent, createEvents);

    const research = database
      .selectObjects({
        sql: selectVillageResearchedUnitsQuery,
        bind: { $village_id: villageId },
        schema: z.strictObject({
          unit_id: unitIdSchema,
          village_id: z.number(),
        }),
      })
      .find((row) => row.unit_id === unitId);

    expect(research).toBeDefined();

    const report = database.selectObject({
      sql: `
        SELECT r.village_id, urr.village_id AS detail_village_id,
          r.timestamp, rti.report_type, roi.report_outcome, ui.unit AS unit_id
        FROM reports r
        JOIN report_type_ids rti ON rti.id = r.type_id
        JOIN report_outcome_ids roi ON roi.id = r.report_outcome_id
        JOIN unit_research_reports urr ON urr.report_id = r.id
        JOIN unit_ids ui ON ui.id = urr.unit_id
        WHERE rti.report_type = 'unitResearch'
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
      }),
    })!;

    expect(report).toStrictEqual({
      village_id: villageId,
      detail_village_id: villageId,
      timestamp: mockEvent.resolvesAt,
      report_type: 'unitResearch',
      report_outcome: 'unitResearched',
      unit_id: unitId,
    });
  });
});
