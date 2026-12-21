import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  getTestVillage,
  prepareTestDatabase,
  seedTestAdventureReports,
  setTestBuildingLevel,
  setTestDeveloperSetting,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { getHunterLodgeCatchableAnimals } from '@pillage-first/game-assets/utils/hunters-lodge';
import { createHuntersLodgeHuntEventMock } from '@pillage-first/mocks/event';
import {
  reportOutcomeSchema,
  reportTypeSchema,
} from '@pillage-first/types/models/report';
import { resourcesSchema } from '@pillage-first/types/models/resource';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { selectResourceSiteResourcesRelevantEffectsByTileIdQuery } from '../../../../queries/effect-queries';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { insertEvents } from '../../../../utils/insert-events';
import {
  assessCaptureAnimalCountByIdQuestCompletion,
  assessCaptureAnimalKindCountQuestCompletion,
} from '../../../../utils/quests';
import { insertReport } from '../../../../utils/report';
import { calculateResourceSiteResourcesAt } from '../../../../utils/resource-site';
import { resolveEvent } from '../../resolve-event';
import { huntersLodgeHuntResolver } from '../hunters-lodge-hunt-resolver';

describe('creation validation', () => {
  test("rejects hunters lodge hunt without a Hunter's Lodge", async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = createTestVillage(
      database,
      "Village without a Hunter's Lodge",
    );
    const event = createHuntersLodgeHuntEventMock({
      villageId,
      huntingPartyLevel: 1,
    });

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(["Hunter's Lodge does not exist"]);
  });

  test("huntersLodgeHunt - returns an error if party level exceeds Hunter's Lodge level", async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    setTestBuildingLevel(database, villageId, 'HUNTERS_LODGE', 2);

    expect(
      getCreationRules(
        database,
        createHuntersLodgeHuntEventMock({
          villageId,
          huntingPartyLevel: 3,
        }),
      ).validate(Date.now()),
    ).toStrictEqual(["Hunter's Lodge level is too low"]);
  });

  test("huntersLodgeHunt - returns an error if Hunter's Lodge is already hunting", async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    setTestBuildingLevel(database, villageId, 'HUNTERS_LODGE', 2);

    insertEvents(database, [
      createHuntersLodgeHuntEventMock({
        villageId,
        huntingPartyLevel: 1,
      }),
    ]);

    expect(
      getCreationRules(
        database,
        createHuntersLodgeHuntEventMock({
          villageId,
          huntingPartyLevel: 1,
        }),
      ).validate(Date.now()),
    ).toStrictEqual(["Hunter's Lodge is busy"]);
  });
});

describe('creation cost', () => {
  test('huntersLodgeHunt - should return wheat cost based on party level', async () => {
    using database = await prepareTestDatabase();

    const cost = getCreationRules(
      database,
      createHuntersLodgeHuntEventMock({
        huntingPartyLevel: 3,
      }),
    ).cost();

    expect(cost).toStrictEqual([0, 0, 0, 300]);
  });

  test('huntersLodgeHunt - should return zero cost if free hunting parties enabled', async () => {
    using database = await prepareTestDatabase();

    setTestDeveloperSetting(database, 'is_free_hunting_parties_enabled', 1);

    const cost = getCreationRules(
      database,
      createHuntersLodgeHuntEventMock({
        huntingPartyLevel: 3,
      }),
    ).cost();

    expect(cost).toStrictEqual([0, 0, 0, 0]);
  });
});

describe('event duration', () => {
  test('huntersLodgeHunt - should return duration based on party level and server speed', async () => {
    using database = await prepareTestDatabase();

    database.exec({
      sql: 'UPDATE servers SET speed = $speed',
      bind: { $speed: 2 },
    });

    const result = getCreationRules(
      database,
      createHuntersLodgeHuntEventMock({
        huntingPartyLevel: 4,
      }),
    ).duration(Date.now());

    expect(result).toBe((4 * 30 * 60 * 1000) / 2);
  });

  test('huntersLodgeHunt - should return zero duration if instant unit travel enabled', async () => {
    using database = await prepareTestDatabase();

    setTestDeveloperSetting(database, 'is_instant_unit_travel_enabled', 1);

    const result = getCreationRules(
      database,
      createHuntersLodgeHuntEventMock({
        huntingPartyLevel: 4,
      }),
    ).duration(Date.now());

    expect(result).toBe(0);
  });
});

describe('createEvents', () => {
  test.each([
    {
      name: 'rejects spending future production',
      offset: 3_600_000,
      reject: true,
    },
    {
      name: 'allows spending production accrued since a past start time',
      offset: -3_600_000,
      reject: false,
    },
  ])('huntersLodgeHunt - $name', async ({ offset, reject }) => {
    using database = await prepareTestDatabase();

    const { id: villageId, tileId } = getTestVillage(database);
    const now = 10_000_000;

    vi.useFakeTimers();
    vi.setSystemTime(now);

    try {
      setTestBuildingLevel(database, villageId, 'HUNTERS_LODGE', 3);

      const updatedAt = Math.min(now, now + offset);

      database.exec({
        sql: `
          UPDATE resource_sites
          SET
            wood = 700,
            clay = 700,
            iron = 700,
            wheat = 0,
            updated_at = $updated_at
          WHERE
            tile_id = $tile_id;
        `,
        bind: { $tile_id: tileId, $updated_at: updatedAt },
      });

      database.exec({
        sql: `
          UPDATE effects
          SET
            value = 3600
          WHERE
            tile_id = $tile_id
            AND source_specifier = 0
            AND effect_id = (SELECT id FROM effect_ids WHERE effect = 'wheatProduction')
            AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'building');
        `,
        bind: { $tile_id: tileId },
      });

      const args = {
        type: 'huntersLodgeHunt' as const,
        villageId,
        huntingPartyLevel: 2,
        startsAt: now + offset,
      };

      const expected = calculateResourceSiteResourcesAt(database, tileId, now);

      if (reject) {
        expect(() => createEvents(database, args)).toThrow(
          'Not enough resources',
        );
      } else {
        expect(expected.currentWheat).toBeGreaterThanOrEqual(200);

        createEvents(database, args);
      }

      expect(
        database.selectObject({
          sql: 'SELECT wheat, updated_at FROM resource_sites WHERE tile_id = $tile_id;',
          bind: { $tile_id: tileId },
          schema: z.strictObject({
            wheat: resourcesSchema.shape.wheat,
            updated_at: z.number(),
          }),
        }),
      ).toStrictEqual(
        reject
          ? { wheat: 0, updated_at: updatedAt }
          : { wheat: expected.currentWheat - 200, updated_at: now },
      );

      expect(
        database.selectValue({
          sql: "SELECT COUNT(*) FROM events WHERE village_id = $village_id AND type = 'huntersLodgeHunt';",
          bind: { $village_id: villageId },
          schema: z.number(),
        }),
      ).toBe(reject ? 0 : 1);
    } finally {
      vi.useRealTimers();
    }
  });

  test('huntersLodgeHunt - should subtract resources and persist calculated duration', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
    const now = 1_000_000;

    vi.useFakeTimers();
    vi.setSystemTime(now);
    setTestBuildingLevel(database, villageId, 'HUNTERS_LODGE', 3);

    database.exec({
      sql: `
        UPDATE resource_sites
        SET
          wood = 700,
          clay = 700,
          iron = 700,
          wheat = 700,
          updated_at = $now
        WHERE
          tile_id = (
            SELECT tile_id
            FROM
              villages
            WHERE
              id = $village_id
          );
      `,
      bind: {
        $village_id: villageId,
        $now: now,
      },
    });

    using selectValue = vi.spyOn(database, 'selectValue');

    createEvents<'huntersLodgeHunt'>(database, {
      type: 'huntersLodgeHunt',
      villageId,
      huntingPartyLevel: 2,
    });

    expect(
      selectValue.mock.calls.filter(
        ([args]) =>
          args.sql === selectResourceSiteResourcesRelevantEffectsByTileIdQuery,
      ),
    ).toHaveLength(1);

    const event = database.selectObject({
      sql: `
        SELECT
          duration,
          JSON_EXTRACT(meta, '$.huntingPartyLevel') AS huntingPartyLevel
        FROM
          events
        WHERE
          village_id = $village_id
          AND type = 'huntersLodgeHunt';
      `,
      bind: {
        $village_id: villageId,
      },
      schema: z.strictObject({
        duration: z.number(),
        huntingPartyLevel: z.number(),
      }),
    })!;

    const resources = database.selectObject({
      sql: `
        SELECT
          wood,
          clay,
          iron,
          wheat
        FROM
          resource_sites
        WHERE
          tile_id = (
            SELECT tile_id
            FROM
              villages
            WHERE
              id = $village_id
          );
      `,
      bind: {
        $village_id: villageId,
      },
      schema: resourcesSchema,
    })!;

    expect(event).toStrictEqual({
      duration: 60 * 60 * 1000,
      huntingPartyLevel: 2,
    });

    expect(resources).toStrictEqual({
      wood: 700,
      clay: 700,
      iron: 700,
      wheat: 500,
    });

    vi.useRealTimers();
  });
});

describe('resolve', () => {
  test('huntersLodgeHunt should not schedule another hunt after resolving', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const now = 1_000_000;

    vi.useFakeTimers();
    vi.setSystemTime(now);

    setTestBuildingLevel(database, villageId, 'HUNTERS_LODGE', 1, 20);

    database.exec({
      sql: `
        UPDATE resource_sites
        SET
          wheat = 1000,
          updated_at = $now
        WHERE
          tile_id = (
            SELECT tile_id
            FROM
              villages
            WHERE
              id = $village_id
          );
      `,
      bind: {
        $village_id: villageId,
        $now: now,
      },
    });

    createEvents<'huntersLodgeHunt'>(database, {
      type: 'huntersLodgeHunt',
      villageId,
      huntingPartyLevel: 1,
    });

    const eventId = database.selectValue({
      sql: `
        SELECT id
        FROM
          events
        WHERE
          village_id = $village_id
          AND type = 'huntersLodgeHunt';
      `,
      bind: {
        $village_id: villageId,
      },
      schema: z.number(),
    })!;

    resolveEvent(database, eventId);

    const remainingHuntCount = database.selectValue({
      sql: `
        SELECT
          COUNT(*)
        FROM
          events
        WHERE
          village_id = $village_id
          AND type = 'huntersLodgeHunt';
      `,
      bind: {
        $village_id: villageId,
      },
      schema: z.number(),
    });

    expect(remainingHuntCount).toBe(0);

    vi.useRealTimers();
  });

  test('huntersLodgeHunt should add one eligible animal to the village', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;

    setTestBuildingLevel(database, villageId, 'HUNTERS_LODGE', 1, 20);

    createEvents<'huntersLodgeHunt'>(database, {
      type: 'huntersLodgeHunt',
      villageId,
      huntingPartyLevel: 1,
    });

    const eventId = database.selectValue({
      sql: `
        SELECT id
        FROM
          events
        WHERE
          village_id = $village_id
          AND type = 'huntersLodgeHunt';
      `,
      bind: {
        $village_id: villageId,
      },
      schema: z.number(),
    })!;

    const wheatProductionFromTroopsBefore = database.selectValue({
      sql: `
        SELECT COALESCE(SUM(e.value), 0)
        FROM
          effects e
            JOIN effect_ids ei ON ei.id = e.effect_id
        WHERE
          e.tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
          AND ei.effect = 'wheatProduction';
      `,
      bind: {
        $village_id: villageId,
      },
      schema: z.number(),
    })!;

    const firstOasisTileId = database.selectValue({
      sql: `
        SELECT tile_id
        FROM
          oasis
        ORDER BY id
        LIMIT 1;
      `,
      schema: z.number(),
    })!;

    resolveEvent(database, eventId);

    const caughtAnimals = database.selectObjects({
      sql: `
        SELECT
          ui.unit AS unitId,
          t.amount,
          t.source_tile_id AS sourceTileId
        FROM
          troops t
            JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE
          t.tile_id = (
            SELECT tile_id
            FROM
              villages
            WHERE
              id = $village_id
          )
          AND ui.unit IN ('RAT', 'SPIDER', 'SERPENT');
      `,
      bind: {
        $village_id: villageId,
      },
      schema: z.strictObject({
        unitId: unitIdSchema,
        amount: z.number(),
        sourceTileId: tileIdSchema,
      }),
    });

    const wheatProductionFromTroopsAfter = database.selectValue({
      sql: `
        SELECT COALESCE(SUM(e.value), 0)
        FROM
          effects e
            JOIN effect_ids ei ON ei.id = e.effect_id
        WHERE
          e.tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
          AND ei.effect = 'wheatProduction';
      `,
      bind: {
        $village_id: villageId,
      },
      schema: z.number(),
    })!;

    expect(caughtAnimals).toHaveLength(1);

    expect(getHunterLodgeCatchableAnimals(1)).toContain(
      caughtAnimals[0].unitId,
    );

    expect(caughtAnimals[0].amount).toBe(1);

    expect(caughtAnimals[0].sourceTileId).toBe(firstOasisTileId);

    expect(wheatProductionFromTroopsAfter).toBe(
      wheatProductionFromTroopsBefore,
    );

    const report = database.selectObject({
      sql: `
        SELECT r.village_id, r.timestamp, rti.report_type, roi.report_outcome,
          hpr.village_tile_id, ui.unit AS unit_id, hpru.amount
        FROM reports r
        JOIN report_type_ids rti ON rti.id = r.type_id
        JOIN report_outcome_ids roi ON roi.id = r.report_outcome_id
        JOIN hunting_party_reports hpr ON hpr.report_id = r.id
        JOIN hunting_party_report_units hpru ON hpru.hunting_party_report_id = hpr.id
        JOIN unit_ids ui ON ui.id = hpru.unit_id
        WHERE rti.report_type = 'huntingParty'
        ORDER BY r.id DESC LIMIT 1;
      `,
      schema: z.strictObject({
        village_id: z.int(),
        timestamp: z.int(),
        report_type: reportTypeSchema,
        report_outcome: reportOutcomeSchema,
        village_tile_id: tileIdSchema,
        unit_id: unitIdSchema,
        amount: z.int(),
      }),
    })!;

    expect(report).toMatchObject({
      village_id: villageId,
      report_type: 'huntingParty',
      report_outcome: 'huntingParty',
      village_tile_id: database.selectValue({
        sql: 'SELECT tile_id FROM villages WHERE id = 1;',
        schema: villageSchema.shape.tileId,
      }),
      unit_id: caughtAnimals[0].unitId,
      amount: 1,
    });

    const completedCaptureQuestCount = database.selectValue({
      sql: `
        SELECT COUNT(*)
        FROM quests
        WHERE
          village_id IS NULL
          AND completed_at IS NOT NULL
          AND quest_id IN (
            'captureAnimalCountById-RAT-1',
            'captureAnimalCountById-SPIDER-1',
            'captureAnimalCountById-SERPENT-1'
          );
      `,
      schema: z.number(),
    });

    expect(completedCaptureQuestCount).toBe(1);
  });
});

const resolveHunt = (database: DbFacade, timestamp: number) =>
  huntersLodgeHuntResolver.resolve(
    database,
    createHuntersLodgeHuntEventMock({
      id: timestamp,
      villageId: 1,
      startsAt: timestamp - 1,
      duration: 1,
      resolvesAt: timestamp,
      huntingPartyLevel: 5,
    }),
    createEvents,
  );

describe('quest completion', () => {
  test('should complete one-of-each animal quest when every catchable animal was captured', async () => {
    using database = await prepareTestDatabase();

    const timestamp = 3000;
    const animals = getHunterLodgeCatchableAnimals(5);
    using random = vi.spyOn(Math, 'random');

    for (const [index] of animals.entries()) {
      random.mockReturnValue((index + 0.5) / animals.length);
      resolveHunt(database, timestamp);
      database.exec({ sql: 'DELETE FROM reports;' });
    }

    assessCaptureAnimalKindCountQuestCompletion(database, timestamp, PLAYER_ID);

    const completedQuest = database.selectValue({
      sql: `
        SELECT completed_at
        FROM quests
        WHERE
          village_id IS NULL
          AND quest_id = $quest_id;
      `,
      bind: {
        $quest_id: `captureAnimalKindCount-${getHunterLodgeCatchableAnimals(5).length}`,
      },
      schema: z.number().nullable(),
    });

    expect(completedQuest).toBe(timestamp);
  });

  test('should count lifetime catches after report deletion', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM reports;' });

    const animals = getHunterLodgeCatchableAnimals(5);
    using _random = vi
      .spyOn(Math, 'random')
      .mockReturnValue((animals.indexOf('TIGER') + 0.5) / animals.length);

    // Seed the earlier catches, then exercise real hunts on both sides of the milestone.
    database.exec({
      sql: `
        INSERT INTO hunting_capture_history (player_id, unit_id, amount)
        SELECT $player_id, id, 48 FROM unit_ids WHERE unit = 'TIGER'
        ON CONFLICT (player_id, unit_id) DO UPDATE SET amount = 48;
      `,
      bind: { $player_id: PLAYER_ID },
    });

    resolveHunt(database, 1);

    const completion = () =>
      database.selectValue({
        sql: "SELECT completed_at FROM quests WHERE village_id IS NULL AND quest_id = 'captureAnimalCountById-TIGER-50';",
        schema: z.number().nullable(),
      });

    expect(completion()).toBeNull();

    database.exec({ sql: 'DELETE FROM reports;' });

    expect(
      database.selectValue({
        sql: 'SELECT COUNT(*) FROM hunting_party_report_units;',
        schema: z.number(),
      }),
    ).toBe(0);

    resolveHunt(database, 3);

    expect(completion()).toBe(3);

    assessCaptureAnimalCountByIdQuestCompletion(
      database,
      'TIGER',
      4,
      PLAYER_ID,
    );

    expect(completion()).toBe(3);
  });

  test('should count lifetime catches after report retention', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM reports;' });

    const animals = getHunterLodgeCatchableAnimals(5);
    using _random = vi
      .spyOn(Math, 'random')
      .mockReturnValue((animals.indexOf('TIGER') + 0.5) / animals.length);

    // Seed the earlier catches, then exercise real hunts on both sides of the milestone.
    database.exec({
      sql: `
        INSERT INTO hunting_capture_history (player_id, unit_id, amount)
        SELECT $player_id, id, 48 FROM unit_ids WHERE unit = 'TIGER'
        ON CONFLICT (player_id, unit_id) DO UPDATE SET amount = 48;
      `,
      bind: { $player_id: PLAYER_ID },
    });

    resolveHunt(database, 1);

    const completion = () =>
      database.selectValue({
        sql: "SELECT completed_at FROM quests WHERE village_id IS NULL AND quest_id = 'captureAnimalCountById-TIGER-50';",
        schema: z.number().nullable(),
      });

    expect(completion()).toBeNull();

    seedTestAdventureReports(database, 1, 999, 2, 0);

    expect(
      database.selectValue({
        sql: 'SELECT COUNT(*) FROM hunting_party_report_units;',
        schema: z.int(),
      }),
    ).toBe(1);

    // This real insertion crosses the unchanged 1,000-report limit and prunes the hunt.
    insertReport(database, {
      villageId: 1,
      timestamp: 2,
      type: 'adventure',
      outcome: 'heroAdventure',
      tags: [],
    });

    expect(
      database.selectValue({
        sql: 'SELECT COUNT(*) FROM reports;',
        schema: z.int(),
      }),
    ).toBe(1000);

    expect(
      database.selectValue({
        sql: 'SELECT COUNT(*) FROM hunting_party_report_units;',
        schema: z.number(),
      }),
    ).toBe(0);

    resolveHunt(database, 3);

    expect(completion()).toBe(3);

    assessCaptureAnimalCountByIdQuestCompletion(
      database,
      'TIGER',
      4,
      PLAYER_ID,
    );

    expect(completion()).toBe(3);
  });
});
