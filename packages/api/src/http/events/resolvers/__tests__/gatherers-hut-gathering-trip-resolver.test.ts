import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  prepareTestDatabase,
  seedTestAdventureReports,
  setTestBuildingLevel,
  setTestDeveloperSetting,
  setTestIdleTroops,
  setTestVillageResources,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { createGatherersHutGatheringTripEventMock } from '@pillage-first/mocks/event';
import {
  reportOutcomeSchema,
  reportTypeSchema,
} from '@pillage-first/types/models/report';
import { resourcesSchema } from '@pillage-first/types/models/resource';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import type { Troop } from '@pillage-first/types/models/troop';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import { selectGatheredResourceCountQuery } from '../../../../queries/quest-queries';
import {
  getCreationRules,
  getDatabaseChangeCount,
  insertTestEvents,
} from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { insertReport } from '../../../../utils/report';
import { getVillageTileId } from '../../../../utils/village';
import { resolveEvent } from '../../resolve-event';
import { gatherersHutGatheringTripResolver } from '../gatherers-hut-gathering-trip-resolver';

describe('creation validation', () => {
  test('allows a full party of 14 at a level one hut', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const tileId = getVillageTileId(database, villageId);
    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 1);
    setTestIdleTroops(database, 'PHALANX', 14, tileId);
    const event = createGatherersHutGatheringTripEventMock({
      villageId,
      troops: [{ unitId: 'PHALANX', amount: 14, tileId, sourceTileId: tileId }],
    });

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('rejects an oversized party without removing troops or scheduling a trip', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const tileId = getVillageTileId(database, villageId);
    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 1);
    setTestIdleTroops(database, 'PHALANX', 15, tileId);
    const before = getDatabaseChangeCount(database);

    expect(() =>
      createEvents<'gatherersHutGatheringTrip'>(database, {
        type: 'gatherersHutGatheringTrip',
        villageId,
        troops: [
          { unitId: 'PHALANX', amount: 15, tileId, sourceTileId: tileId },
        ],
      }),
    ).toThrow("Gatherer's Hut party size exceeded");
    expect(getDatabaseChangeCount(database)).toBe(before);
  });

  test("gatherersHutGatheringTrip - returns an error if Gatherer's Hut does not exist", async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops: [
            {
              unitId: 'PHALANX',
              amount: 1,
              tileId: villageTileId,
              sourceTileId: villageTileId,
            },
          ],
        }),
      ).validate(Date.now()),
    ).toStrictEqual(["Gatherer's Hut does not exist"]);
  });

  test('gatherersHutGatheringTrip - should enforce party size by hut level', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 1);
    setTestIdleTroops(database, 'PHALANX', 15, villageTileId);

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops: [
            {
              unitId: 'PHALANX',
              amount: 15,
              tileId: villageTileId,
              sourceTileId: villageTileId,
            },
          ],
        }),
      ).validate(Date.now()),
    ).toStrictEqual(["Gatherer's Hut party size exceeded"]);
  });

  test('gatherersHutGatheringTrip - should require idle home troops', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 1);

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops: [
            {
              unitId: 'PHALANX',
              amount: 1,
              tileId: villageTileId,
              sourceTileId: villageTileId + 1,
            },
          ],
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Gathering trips can only include idle home troops']);
  });

  test("gatherersHutGatheringTrip - should require troops from player's tribe", async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 1);
    setTestIdleTroops(database, 'LEGIONNAIRE', 1, villageTileId);

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops: [
            {
              unitId: 'LEGIONNAIRE',
              amount: 1,
              tileId: villageTileId,
              sourceTileId: villageTileId,
            },
          ],
        }),
      ).validate(Date.now()),
    ).toStrictEqual([
      "Gathering trips can only include troops from player's tribe",
    ]);
  });

  test('gatherersHutGatheringTrip - should reject hero', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 1);

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops: [
            {
              unitId: 'HERO',
              amount: 1,
              tileId: villageTileId,
              sourceTileId: villageTileId,
            },
          ],
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Gathering trips can only include regular troops']);
  });

  test('gatherersHutGatheringTrip - should require enough idle troops', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 1);
    setTestIdleTroops(database, 'PHALANX', 1, villageTileId);

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops: [
            {
              unitId: 'PHALANX',
              amount: 2,
              tileId: villageTileId,
              sourceTileId: villageTileId,
            },
          ],
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Not enough idle troops available']);
  });

  const createMixedParty = (
    database: Awaited<ReturnType<typeof prepareTestDatabase>>,
  ) => {
    const villageId = 1;
    const tileId = getVillageTileId(database, villageId);

    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 20);
    const event = createGatherersHutGatheringTripEventMock({
      villageId,
      troops: [
        { unitId: 'PHALANX', amount: 1, tileId, sourceTileId: tileId },
        { unitId: 'PHALANX', amount: 1, tileId, sourceTileId: tileId },
        {
          unitId: 'SWORDSMAN',
          amount: 1,
          tileId,
          sourceTileId: tileId,
        },
      ],
    });
    return { event, tileId };
  };

  test('allows duplicate entries when enough troops are idle', async () => {
    using database = await prepareTestDatabase();

    const { event, tileId } = createMixedParty(database);
    setTestIdleTroops(database, 'PHALANX', 2, tileId);
    setTestIdleTroops(database, 'SWORDSMAN', 1, tileId);

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('rejects duplicate entries that exceed the idle troop count', async () => {
    using database = await prepareTestDatabase();

    const { event, tileId } = createMixedParty(database);
    setTestIdleTroops(database, 'PHALANX', 1, tileId);
    setTestIdleTroops(database, 'SWORDSMAN', 1, tileId);

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Not enough idle troops available']);
  });

  test('rejects a mixed party when one unit type is missing', async () => {
    using database = await prepareTestDatabase();

    const { event, tileId } = createMixedParty(database);
    setTestIdleTroops(database, 'PHALANX', 2, tileId);
    database.exec({
      sql: `
        DELETE
        FROM troops
        WHERE tile_id = $tile_id
          AND source_tile_id = $tile_id
          AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'SWORDSMAN')
      `,
      bind: { $tile_id: tileId },
    });

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Not enough idle troops available']);
  });

  test('gatherersHutGatheringTrip - should allow one trip at a time', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 1);
    setTestIdleTroops(database, 'PHALANX', 10, villageTileId);

    const troops = [
      {
        unitId: 'PHALANX',
        amount: 1,
        tileId: villageTileId,
        sourceTileId: villageTileId,
      },
    ] satisfies Troop[];

    createEvents<'gatherersHutGatheringTrip'>(database, {
      type: 'gatherersHutGatheringTrip',
      villageId,
      troops,
    });

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops,
        }),
      ).validate(Date.now()),
    ).toStrictEqual(["Gatherer's Hut is busy"]);
  });
});

describe('insert side effects', () => {
  test('gatherersHutGatheringTrip - should remove troops when created', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestIdleTroops(database, 'PHALANX', 10, villageTileId);

    insertTestEvents(database, [
      createGatherersHutGatheringTripEventMock({
        villageId,
        troops: [
          {
            unitId: 'PHALANX',
            amount: 4,
            tileId: villageTileId,
            sourceTileId: villageTileId,
          },
        ],
      }),
    ]);

    const remainingTroops = database.selectValue({
      sql: `
        SELECT amount
        FROM troops
        WHERE
          unit_id = (SELECT id FROM unit_ids WHERE unit = 'PHALANX')
          AND tile_id = $tile_id
          AND source_tile_id = $tile_id;
      `,
      bind: {
        $tile_id: villageTileId,
      },
      schema: z.number(),
    })!;

    expect(remainingTroops).toBe(6);
  });
});

describe('event duration', () => {
  test('gatherersHutGatheringTrip - should use 48 to 72 minute duration range', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);
    const now = 1_000_000;

    vi.useFakeTimers();
    vi.setSystemTime(now);

    const duration = getCreationRules(
      database,
      createGatherersHutGatheringTripEventMock({
        villageId,
        startsAt: now,
        troops: [
          {
            unitId: 'PHALANX',
            amount: 1,
            tileId: villageTileId,
            sourceTileId: villageTileId,
          },
        ],
      }),
    ).duration(Date.now());

    expect(duration).toBeGreaterThanOrEqual(48 * 60_000);

    expect(duration).toBeLessThanOrEqual(72 * 60_000);

    vi.useRealTimers();
  });

  test('gatherersHutGatheringTrip - should lock duration to completed trip count', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    const event = createGatherersHutGatheringTripEventMock({
      villageId,
      startsAt: 1_000_000,
      troops: [
        {
          unitId: 'PHALANX',
          amount: 1,
          tileId: villageTileId,
          sourceTileId: villageTileId,
        },
      ],
    });

    const retriedEvent = createGatherersHutGatheringTripEventMock({
      villageId,
      startsAt: 2_000_000,
      troops: event.troops,
    });

    expect(getCreationRules(database, retriedEvent).duration(Date.now())).toBe(
      getCreationRules(database, event).duration(Date.now()),
    );
  });

  test('gatherersHutGatheringTrip - should return zero duration if instant unit travel enabled', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestDeveloperSetting(database, 'is_instant_unit_travel_enabled', 1);

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops: [
            {
              unitId: 'PHALANX',
              amount: 1,
              tileId: villageTileId,
              sourceTileId: villageTileId,
            },
          ],
        }),
      ).duration(Date.now()),
    ).toBe(0);
  });
});

describe('resolve', () => {
  test('gatherersHutGatheringTrip should return troops and add gathered resources', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const now = 1_000_000;

    vi.useFakeTimers();
    vi.setSystemTime(now);

    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 1);
    setTestDeveloperSetting(database, 'is_instant_unit_travel_enabled', 1);

    const villageTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
      bind: {
        $village_id: villageId,
      },
      schema: villageSchema.shape.tileId,
    })!;

    setTestIdleTroops(database, 'PHALANX', 10, villageTileId);
    setTestVillageResources(
      database,
      villageTileId,
      {
        wood: 100,
        clay: 100,
        iron: 100,
        wheat: 100,
      },
      now,
    );

    createEvents<'gatherersHutGatheringTrip'>(database, {
      type: 'gatherersHutGatheringTrip',
      villageId,
      troops: [
        {
          unitId: 'PHALANX',
          amount: 5,
          tileId: villageTileId,
          sourceTileId: villageTileId,
        },
      ],
    });

    const troopsAfterDeparture = database.selectValue({
      sql: `
        SELECT amount
        FROM troops
        WHERE
          unit_id = (SELECT id FROM unit_ids WHERE unit = 'PHALANX')
          AND tile_id = $tile_id
          AND source_tile_id = $tile_id;
      `,
      bind: {
        $tile_id: villageTileId,
      },
      schema: z.number(),
    })!;

    expect(troopsAfterDeparture).toBe(5);

    const eventId = database.selectValue({
      sql: `
        SELECT id
        FROM events
        WHERE
          village_id = $village_id
          AND type = 'gatherersHutGatheringTrip';
      `,
      bind: {
        $village_id: villageId,
      },
      schema: z.number(),
    })!;

    resolveEvent(database, eventId);

    const troopsAfterReturn = database.selectValue({
      sql: `
        SELECT amount
        FROM troops
        WHERE
          unit_id = (SELECT id FROM unit_ids WHERE unit = 'PHALANX')
          AND tile_id = $tile_id
          AND source_tile_id = $tile_id;
      `,
      bind: {
        $tile_id: villageTileId,
      },
      schema: z.number(),
    })!;

    const resources = database.selectObject({
      sql: `
        SELECT wood, clay, iron, wheat
        FROM resource_sites
        WHERE tile_id = $tile_id;
      `,
      bind: {
        $tile_id: villageTileId,
      },
      schema: resourcesSchema,
    })!;

    expect(troopsAfterReturn).toBe(10);

    expect(resources).toStrictEqual({
      wood: 105,
      clay: 105,
      iron: 105,
      wheat: 105,
    });

    const completedGatheringTripCount = database.selectValue({
      sql: 'SELECT completed FROM gatherers_hut_expeditions WHERE village_id = $village_id;',
      bind: {
        $village_id: villageId,
      },
      schema: z.number(),
    })!;

    expect(completedGatheringTripCount).toBe(1);

    const report = database.selectObject({
      sql: `
        SELECT r.village_id, rti.report_type, roi.report_outcome,
          ger.village_tile_id, ger.loot_wood, ger.loot_clay,
          ger.loot_iron, ger.loot_wheat, ui.unit AS unit_id, geru.amount
        FROM reports r
        JOIN report_type_ids rti ON rti.id = r.type_id
        JOIN report_outcome_ids roi ON roi.id = r.report_outcome_id
        JOIN gathering_expedition_reports ger ON ger.report_id = r.id
        JOIN gathering_expedition_report_units geru ON geru.gathering_expedition_report_id = ger.id
        JOIN unit_ids ui ON ui.id = geru.unit_id
        WHERE rti.report_type = 'gatheringExpedition'
        ORDER BY r.id DESC LIMIT 1;
      `,
      schema: z.strictObject({
        village_id: z.int(),
        report_type: reportTypeSchema,
        report_outcome: reportOutcomeSchema,
        village_tile_id: tileIdSchema,
        loot_wood: resourcesSchema.shape.wood,
        loot_clay: resourcesSchema.shape.clay,
        loot_iron: resourcesSchema.shape.iron,
        loot_wheat: resourcesSchema.shape.wheat,
        unit_id: unitIdSchema,
        amount: z.int(),
      }),
    })!;

    expect(report).toStrictEqual({
      village_id: villageId,
      report_type: 'gatheringExpedition',
      report_outcome: 'gatheringExpedition',
      village_tile_id: villageTileId,
      loot_wood: 5,
      loot_clay: 5,
      loot_iron: 5,
      loot_wheat: 5,
      unit_id: 'PHALANX',
      amount: 5,
    });

    const completedGatheringQuest = database.selectValue({
      sql: `
        SELECT completed_at
        FROM quests
        WHERE
          village_id IS NULL
          AND quest_id = 'gatheredResourceCount-20';
      `,
      schema: z.number().nullable(),
    });

    expect(completedGatheringQuest).toBe(now);

    vi.useRealTimers();
  });
});

describe('quest completion', () => {
  const prepareGatheringProgress = (
    database: Awaited<ReturnType<typeof prepareTestDatabase>>,
  ) => {
    const villageId = 1;

    const tileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
      bind: { $village_id: villageId },
      schema: villageSchema.shape.tileId,
    })!;

    const resolveExpedition = (resolvesAt: number, amount: number) =>
      gatherersHutGatheringTripResolver.resolve(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          resolvesAt,
          troops: [{ unitId: 'PHALANX', amount, tileId, sourceTileId: tileId }],
        }),
        createEvents,
      );

    const getProgress = () =>
      database.selectValue({
        sql: selectGatheredResourceCountQuery,
        bind: { $player_id: PLAYER_ID },
        schema: z.number(),
      });

    const getCompletion = () =>
      database.selectValue({
        sql: "SELECT completed_at FROM quests WHERE quest_id = 'gatheredResourceCount-100';",
        schema: z.number().nullable(),
      });

    const getReportCount = () =>
      database.selectValue({
        sql: 'SELECT COUNT(*) FROM gathering_expedition_reports;',
        schema: z.number(),
      });

    resolveExpedition(1, 24);

    expect(getReportCount()).toBe(1);

    expect(getProgress()).toBe(96);

    expect(getCompletion()).toBeNull();
    const checkProgress = () => {
      expect(getReportCount()).toBe(0);

      expect(getProgress()).toBe(96);

      database.exec({
        sql: "INSERT INTO report_generation_settings (player_id, filter) VALUES ($player_id, 'gatheringExpedition');",
        bind: { $player_id: PLAYER_ID },
      });

      resolveExpedition(4, 1);

      expect(getReportCount()).toBe(0);

      expect(getProgress()).toBe(100);

      expect(getCompletion()).toBe(4);
    };
    return { villageId, checkProgress };
  };

  test('keeps gathering progress after report deletion', async () => {
    using database = await prepareTestDatabase();

    const { checkProgress } = prepareGatheringProgress(database);
    database.exec({ sql: 'DELETE FROM reports;' });

    checkProgress();
  });

  test('keeps gathering progress after the report retention limit is reached', async () => {
    using database = await prepareTestDatabase();

    const { villageId, checkProgress } = prepareGatheringProgress(database);
    seedTestAdventureReports(database, villageId, 999, 2, 0);

    insertReport(database, {
      villageId,
      timestamp: 3,
      type: 'adventure',
      outcome: 'heroAdventure',
      tags: [],
    });

    checkProgress();
  });
});
