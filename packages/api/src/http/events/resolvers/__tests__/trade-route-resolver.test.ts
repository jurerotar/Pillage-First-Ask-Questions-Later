import { afterEach, describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  getTestVillage,
  prepareTestDatabase,
  setTestBuildingLevel,
  setTestVillageResources,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import {
  createResourceTransferEventMock,
  createTradeRouteEventMock,
} from '@pillage-first/mocks/event';
import { reportOutcomeSchema } from '@pillage-first/types/models/report';
import type { Resources } from '@pillage-first/types/models/resource';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { getEffectIds } from '../../../../cache/effect-id-cache';
import { insertTradeRouteQuery } from '../../../../queries/trade-route-queries';
import { insertEventFixture } from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { insertEvents } from '../../../../utils/insert-events';
import { calculateResourceSiteResourcesAt } from '../../../../utils/resource-site';
import { scheduleTradeRoute } from '../../../../utils/trade-routes';
import { resolveEvent } from '../../resolve-event';
import {
  initScheduler,
  resetSchedulerForTesting,
  scheduleNextEvent,
} from '../../scheduler/scheduler';
import { createSchedulerDataSource } from '../../scheduler/scheduler-data-source';
import { getVillageResources, NOW } from './marketplace-helpers';

const insertTradeRoute = (
  database: Awaited<ReturnType<typeof prepareTestDatabase>>,
  villageId: number,
  targetVillageId: number,
  resources: Resources,
  minimumResources: Resources,
  minimumMerchants = 0,
) => {
  const routeId = database.selectValue({
    sql: insertTradeRouteQuery,
    bind: {
      $village_id: villageId,
      $target_village_id: targetVillageId,
      $resources: JSON.stringify(resources),
      $minimum_resources: JSON.stringify(minimumResources),
      $minimum_merchants: minimumMerchants,
      $interval: 3_600_000,
      $starts_at: NOW,
    },
    schema: z.number(),
  })!;

  scheduleTradeRoute(createEvents, database, routeId, villageId, NOW);

  return database.selectValue({
    sql: "SELECT id FROM events WHERE type = 'tradeRoute';",
    schema: z.number(),
  })!;
};

describe('trade route', () => {
  const prepareRoute = (
    database: Awaited<ReturnType<typeof prepareTestDatabase>>,
    minimumWood = 0,
  ) => {
    database.exec({ sql: 'DELETE FROM events;' });

    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    const source = getTestVillage(database);
    const target = createTestVillage(database, 'Query Budget Target', {
      resourceSite: { updatedAt: NOW },
    });

    setTestBuildingLevel(database, source.id, 'MARKETPLACE', 1, 32);

    const resources = { wood: 500, clay: 500, iron: 500, wheat: 500 };

    setTestVillageResources(database, source.tileId, resources, NOW);

    const eventId = insertTradeRoute(
      database,
      source.id,
      target.id,
      { wood: 100, clay: 0, iron: 0, wheat: 0 },
      {
        wood: minimumWood,
        clay: 0,
        iron: 0,
        wheat: 0,
      },
    );
    return { source, target, eventId, resources };
  };

  const checkRoute = (
    database: Awaited<ReturnType<typeof prepareTestDatabase>>,
    { source, eventId, resources }: ReturnType<typeof prepareRoute>,
    {
      statements,
      wood,
      transfers,
    }: { statements: number; wood: number; transfers: number },
  ) => {
    // Count steady-state statements separately from the one-time effect ID lookup.
    getEffectIds(database);

    const methods = [
      'selectObject',
      'selectObjects',
      'selectValue',
      'selectValues',
      'exec',
    ] as const;
    const queries = methods.map((method) => vi.spyOn(database, method));

    try {
      resolveEvent(database, eventId);

      const calls = queries.flatMap((query) => query.mock.calls);

      expect(calls).toHaveLength(statements);

      expect(calls.some(([args]) => args.sql.includes('AS nextAt'))).toBe(
        false,
      );
    } finally {
      for (const query of queries) {
        query.mockRestore();
      }
    }

    expect(getVillageResources(database, source.tileId)).toStrictEqual({
      ...resources,
      wood,
    });

    expect(
      database.selectValue({
        sql: "SELECT COUNT(*) FROM events WHERE type = 'resourceTransfer';",
        schema: z.number(),
      }),
    ).toBe(transfers);

    expect(
      database.selectValue({
        sql: "SELECT COUNT(*) FROM events WHERE type = 'tradeRoute' AND starts_at = $next_at;",
        bind: { $next_at: NOW + 3_600_000 },
        schema: z.number(),
      }),
    ).toBe(1);
  };

  test('dispatches a transfer and schedules the next departure', async () => {
    using database = await prepareTestDatabase();

    const route = prepareRoute(database);

    checkRoute(database, route, { statements: 14, wood: 400, transfers: 1 });
  });

  test('skips departure when no wood exceeds the reserve', async () => {
    using database = await prepareTestDatabase();

    const route = prepareRoute(database, 500);

    checkRoute(database, route, { statements: 5, wood: 500, transfers: 0 });
  });

  test('skips departure when the only merchant is returning', async () => {
    using database = await prepareTestDatabase();

    const route = prepareRoute(database);
    insertEvents(database, [
      createResourceTransferEventMock({
        villageId: route.source.id,
        targetVillageId: route.source.id,
        originTileId: route.target.tileId,
        targetTileId: route.source.tileId,
        resources: { wood: 0, clay: 0, iron: 0, wheat: 0 },
        merchantAmount: 1,
        startsAt: NOW,
        duration: 7_200_000,
      }),
    ]);

    checkRoute(database, route, { statements: 6, wood: 500, transfers: 1 });
  });

  test('skips departure when the target changes ownership', async () => {
    using database = await prepareTestDatabase();

    const route = prepareRoute(database);
    database.exec({
      sql: 'UPDATE villages SET player_id = (SELECT id FROM players WHERE id != $player_id LIMIT 1) WHERE id = $id;',
      bind: { $player_id: PLAYER_ID, $id: route.target.id },
    });

    checkRoute(database, route, { statements: 3, wood: 500, transfers: 0 });
  });

  const prepareInactiveRoute = (
    database: Awaited<ReturnType<typeof prepareTestDatabase>>,
  ) => {
    database.exec({ sql: 'DELETE FROM events;' });

    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const source = getTestVillage(database);
    const target = createTestVillage(database, 'Inactive Route Target');
    const resources = { wood: 500, clay: 500, iron: 500, wheat: 500 };

    setTestVillageResources(database, source.tileId, resources, NOW);

    const eventId = insertTradeRoute(
      database,
      source.id,
      target.id,
      { wood: 100, clay: 0, iron: 0, wheat: 0 },
      { wood: 0, clay: 0, iron: 0, wheat: 0 },
    );
    const checkIgnored = () => {
      createSchedulerDataSource(database).resolveEvent(eventId);

      expect(getVillageResources(database, source.tileId)).toStrictEqual(
        resources,
      );

      expect(
        database.selectValue({
          sql: 'SELECT COUNT(*) FROM events;',
          schema: z.number(),
        }),
      ).toBe(0);
    };
    return { eventId, target, checkIgnored };
  };

  test('ignores a deleted route', async () => {
    using database = await prepareTestDatabase();

    const { checkIgnored } = prepareInactiveRoute(database);
    database.exec({ sql: 'DELETE FROM trade_routes;' });

    checkIgnored();
  });

  test('ignores a paused route', async () => {
    using database = await prepareTestDatabase();

    const { checkIgnored } = prepareInactiveRoute(database);
    database.exec({ sql: 'UPDATE trade_routes SET paused = 1;' });

    checkIgnored();
  });

  test('ignores a route scheduled for the wrong village', async () => {
    using database = await prepareTestDatabase();

    const { checkIgnored, eventId, target } = prepareInactiveRoute(database);
    database.exec({
      sql: 'UPDATE events SET village_id = $village_id WHERE id = $id;',
      bind: { $village_id: target.id, $id: eventId },
    });

    checkIgnored();
  });

  test.each([
    ['single', 'resourceTransfer'],
    ['batch', 'resourceTransfer'],
    ['single', 'tradeRoute'],
    ['batch', 'tradeRoute'],
  ] as const)(
    'tradeRoute rolls back a failed %s resolution when inserting %s fails',
    async (mode, failedType) => {
      using database = await prepareTestDatabase();

      database.exec({ sql: 'DELETE FROM events;' });

      vi.useFakeTimers();
      vi.setSystemTime(NOW);

      const source = getTestVillage(database);
      const target = createTestVillage(database, 'Rollback Route Target', {
        resourceSite: { updatedAt: NOW },
      });

      setTestBuildingLevel(database, source.id, 'MARKETPLACE', 1, 32);

      const resources = { wood: 500, clay: 500, iron: 500, wheat: 500 };

      setTestVillageResources(database, source.tileId, resources, NOW);

      const eventId = insertTradeRoute(
        database,
        source.id,
        target.id,
        { wood: 100, clay: 0, iron: 0, wheat: 0 },
        { wood: 0, clay: 0, iron: 0, wheat: 0 },
      );

      const before = database.selectObjects({
        sql: 'SELECT * FROM events ORDER BY id;',
        schema: z.record(z.string(), z.unknown()),
      });

      database.execMulti({
        sql: `CREATE TEMP TRIGGER fail_route_event_insert
          BEFORE INSERT ON events WHEN NEW.type = '${failedType}'
          BEGIN SELECT RAISE(ABORT, 'simulated event insertion failure'); END;`,
      });

      const scheduler = createSchedulerDataSource(database);

      expect(() =>
        mode === 'single'
          ? scheduler.resolveEvent(eventId)
          : scheduler.resolveEvents([eventId]),
      ).toThrow('simulated event insertion failure');

      expect(getVillageResources(database, source.tileId)).toStrictEqual(
        resources,
      );

      expect(
        database.selectObjects({
          sql: 'SELECT * FROM events ORDER BY id;',
          schema: z.record(z.string(), z.unknown()),
        }),
      ).toStrictEqual(before);
    },
  );

  afterEach(() => {
    resetSchedulerForTesting();
    vi.useRealTimers();
  });

  const runOvernightRoute = async (shipment: number, offline: boolean) => {
    const hour = 3_600_000;
    const end = NOW + 16 * hour;

    using database = await prepareTestDatabase();

    resetSchedulerForTesting();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    database.exec({ sql: 'DELETE FROM events;' });
    database.exec({ sql: 'DELETE FROM effects;' });

    const source = getTestVillage(database);
    const target = createTestVillage(database, 'Overnight Target', {
      resourceSite: { updatedAt: NOW },
    });
    setTestBuildingLevel(database, source.id, 'MARKETPLACE', 20, 32);

    for (const [tileId, production, capacity] of [
      [source.tileId, 34000, 100000],
      [target.tileId, -shipment, 320000],
    ]) {
      for (const [effect, value] of [
        ['wheatProduction', production],
        ['granaryCapacity', capacity],
        ['warehouseCapacity', capacity],
        ['merchantCapacity', 100000],
      ] as const) {
        database.exec({
          sql: `
            INSERT INTO effects (effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
            SELECT ei.id, $value, et.id, es.id, eso.id, $tile_id, 0
            FROM effect_ids ei, effect_type_ids et, effect_scope_ids es, effect_source_ids eso
            WHERE ei.effect = $effect AND et.type = 'base'
              AND es.scope = 'village' AND eso.source = 'building';
          `,
          bind: { $effect: effect, $value: value, $tile_id: tileId },
        });
      }
    }

    setTestVillageResources(
      database,
      source.tileId,
      {
        wood: 0,
        clay: 0,
        iron: 0,
        wheat: 0,
      },
      NOW,
    );
    setTestVillageResources(
      database,
      target.tileId,
      {
        wood: 0,
        clay: 0,
        iron: 0,
        wheat: 320000,
      },
      NOW,
    );
    insertTradeRoute(
      database,
      source.id,
      target.id,
      { wood: 0, clay: 0, iron: 0, wheat: shipment },
      { wood: 0, clay: 0, iron: 0, wheat: 0 },
    );

    const dataSource = createSchedulerDataSource(database);
    initScheduler(dataSource);

    if (offline) {
      vi.setSystemTime(end);
      scheduleNextEvent(dataSource);
    } else {
      scheduleNextEvent(dataSource);
      vi.advanceTimersByTime(16 * hour);
    }

    const result = {
      source: calculateResourceSiteResourcesAt(database, source.tileId, end)
        .currentWheat,
      target: calculateResourceSiteResourcesAt(database, target.tileId, end)
        .currentWheat,
      reports: database.selectValue({
        sql: 'SELECT COUNT(*) FROM trade_reports;',
        schema: z.number(),
      }),
    };

    resetSchedulerForTesting();

    return result;
  };

  test.each([
    [6000, 94000],
    [25000, 75000],
  ])(
    'offline hourly crop routes of %i match live processing',
    async (shipment, expectedSource) => {
      const live = await runOvernightRoute(shipment, false);
      const offline = await runOvernightRoute(shipment, true);

      expect(offline).toStrictEqual(live);
      expect(offline.source).toBe(expectedSource);
      expect(offline.target).toBeGreaterThan(200000);
      expect(offline.reports).toBeGreaterThan(0);
    },
  );

  test('overdue routes preserve the resource reserve at departure time', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events;' });
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    const source = getTestVillage(database);
    const target = createTestVillage(database, 'Overdue Reserve Target', {
      resourceSite: { updatedAt: NOW },
    });
    setTestBuildingLevel(database, source.id, 'MARKETPLACE', 1, 32);
    setTestVillageResources(
      database,
      source.tileId,
      {
        wood: 500,
        clay: 500,
        iron: 500,
        wheat: 500,
      },
      NOW,
    );
    const eventId = insertTradeRoute(
      database,
      source.id,
      target.id,
      { wood: 200, clay: 0, iron: 0, wheat: 0 },
      { wood: 400, clay: 0, iron: 0, wheat: 0 },
    );

    vi.setSystemTime(NOW + 16 * 3_600_000);
    resolveEvent(database, eventId);

    expect(getVillageResources(database, source.tileId).wood).toBe(400);

    expect(
      database.selectValue({
        sql: "SELECT JSON_EXTRACT(meta, '$.resources.wood') FROM events WHERE type = 'resourceTransfer';",
        schema: z.number(),
      }),
    ).toBe(100);

    expect(
      database.selectValue({
        sql: 'SELECT updated_at FROM resource_sites WHERE tile_id = $tile_id;',
        bind: { $tile_id: source.tileId },
        schema: z.number(),
      }),
    ).toBe(NOW);
  });

  test('tradeRoute should create a transfer and schedule the next route trigger', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events;' });
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    const sourceVillage = getTestVillage(database);
    const targetVillage = createTestVillage(database, 'Trade Route Target', {
      resourceSite: { updatedAt: NOW },
    });
    const interval = 6 * 60 * 60 * 1000;

    setTestBuildingLevel(database, sourceVillage.id, 'MARKETPLACE', 1, 32);
    setTestVillageResources(
      database,
      sourceVillage.tileId,
      {
        wood: 500,
        clay: 500,
        iron: 500,
        wheat: 500,
      },
      NOW,
    );

    const routeId = database.selectValue({
      sql: `
        INSERT INTO trade_routes (
          village_id,
          target_village_id,
          resources,
          interval,
          starts_at
        )
        VALUES ($source, $target, $resources, $interval, $starts_at)
        RETURNING id;
      `,
      bind: {
        $source: sourceVillage.id,
        $target: targetVillage.id,
        $resources: JSON.stringify({
          wood: 100,
          clay: 50,
          iron: 25,
          wheat: 10,
        }),
        $interval: interval,
        $starts_at: NOW,
      },
      schema: z.number(),
    })!;

    const eventId = insertEventFixture(
      database,
      createTradeRouteEventMock({
        villageId: sourceVillage.id,
        tradeRouteId: routeId,
        startsAt: NOW,
        duration: 0,
      }),
    );

    resolveEvent(database, eventId);

    const eventCounts = database.selectObjects({
      sql: `
        SELECT type, COUNT(*) AS count
        FROM events
        GROUP BY type
        ORDER BY type;
      `,
      schema: z.strictObject({
        type: z.string(),
        count: z.number(),
      }),
    });

    const nextTradeRoute = database.selectObject({
      sql: `
        SELECT
          starts_at,
          duration,
          village_id,
          (
            SELECT interval
            FROM trade_routes
            WHERE id = JSON_EXTRACT(events.meta, '$.tradeRouteId')
          ) AS interval,
          JSON_TYPE(meta, '$.merchantAmount') AS merchant_amount_type
        FROM events
        WHERE type = 'tradeRoute';
      `,
      schema: z.strictObject({
        starts_at: z.number(),
        duration: z.number(),
        village_id: z.number(),
        interval: z.number(),
        merchant_amount_type: z.string().nullable(),
      }),
    })!;

    expect(eventCounts).toStrictEqual([
      { type: 'resourceTransfer', count: 1 },
      { type: 'tradeRoute', count: 1 },
    ]);

    expect(nextTradeRoute).toStrictEqual({
      starts_at: NOW + interval,
      duration: 0,
      village_id: sourceVillage.id,
      interval,
      merchant_amount_type: null,
    });

    expect(getVillageResources(database, sourceVillage.tileId)).toStrictEqual({
      wood: 400,
      clay: 450,
      iron: 475,
      wheat: 490,
    });

    const transferEventId = database.selectValue({
      sql: "SELECT id FROM events WHERE type = 'resourceTransfer';",
      schema: z.number(),
    })!;

    resolveEvent(database, transferEventId);

    const tradeReport = database.selectObject({
      sql: `
        SELECT r.village_id, roi.report_outcome, tr.origin_tile_id, tr.target_tile_id
        FROM reports r
        JOIN report_outcome_ids roi ON roi.id = r.report_outcome_id
        JOIN trade_reports tr ON tr.report_id = r.id
        WHERE tr.origin_tile_id = $origin_tile_id
          AND tr.target_tile_id = $target_tile_id;
      `,
      bind: {
        $origin_tile_id: sourceVillage.tileId,
        $target_tile_id: targetVillage.tileId,
      },
      schema: z.strictObject({
        village_id: z.number(),
        report_outcome: reportOutcomeSchema,
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
      }),
    });

    expect(tradeReport).toStrictEqual({
      village_id: targetVillage.id,
      report_outcome: 'incomingMerchantsArrived',
      origin_tile_id: sourceVillage.tileId,
      target_tile_id: targetVillage.tileId,
    });
  });

  test('tradeRoute sizes merchants for the surplus delivery and allows exactly the reserved number to remain free', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events;' });
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    const source = getTestVillage(database);
    const target = createTestVillage(database, 'Surplus Route Target', {
      resourceSite: { updatedAt: NOW },
    });

    setTestBuildingLevel(database, source.id, 'MARKETPLACE', 3, 32);
    setTestVillageResources(
      database,
      source.tileId,
      {
        wood: 400,
        clay: 300,
        iron: 200,
        wheat: 500,
      },
      NOW,
    );

    const eventId = insertTradeRoute(
      database,
      source.id,
      target.id,
      { wood: 800, clay: 300, iron: 300, wheat: 50 },
      { wood: 300, clay: 300, iron: 300, wheat: 300 },
      2,
    );

    resolveEvent(database, eventId);

    const transfer = database.selectValue({
      sql: "SELECT meta FROM events WHERE type = 'resourceTransfer';",
      schema: z.string().transform((value): unknown => JSON.parse(value)),
    });

    expect(transfer).toMatchObject({
      resources: { wood: 100, clay: 0, iron: 0, wheat: 50 },
      repeatResources: { wood: 100, clay: 0, iron: 0, wheat: 50 },
      merchantAmount: 1,
    });

    expect(getVillageResources(database, source.tileId)).toStrictEqual({
      wood: 300,
      clay: 300,
      iron: 200,
      wheat: 450,
    });

    expect(
      database.selectValue({
        sql: "SELECT starts_at FROM events WHERE type = 'tradeRoute';",
        schema: z.number(),
      }),
    ).toBe(NOW + 3_600_000);
  });

  test('tradeRoute skips an empty surplus and runs a later departure when stock recovers', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events;' });
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    const source = getTestVillage(database);
    const target = createTestVillage(database, 'Reserve Route Target', {
      resourceSite: { updatedAt: NOW },
    });

    setTestBuildingLevel(database, source.id, 'MARKETPLACE', 1, 32);
    setTestVillageResources(
      database,
      source.tileId,
      {
        wood: 400,
        clay: 300,
        iron: 200,
        wheat: 500,
      },
      NOW,
    );

    const eventId = insertTradeRoute(
      database,
      source.id,
      target.id,
      { wood: 100, clay: 100, iron: 0, wheat: 100 },
      { wood: 400, clay: 500, iron: 200, wheat: 500 },
    );

    resolveEvent(database, eventId);

    expect(
      database.selectValue({
        sql: "SELECT COUNT(*) FROM events WHERE type = 'resourceTransfer';",
        schema: z.number(),
      }),
    ).toBe(0);

    expect(getVillageResources(database, source.tileId)).toStrictEqual({
      wood: 400,
      clay: 300,
      iron: 200,
      wheat: 500,
    });

    const nextEvent = database.selectObject({
      sql: "SELECT id, starts_at FROM events WHERE type = 'tradeRoute';",
      schema: z.strictObject({ id: z.number(), starts_at: z.number() }),
    })!;

    expect(nextEvent.starts_at).toBe(NOW + 3_600_000);

    vi.setSystemTime(nextEvent.starts_at);
    setTestVillageResources(
      database,
      source.tileId,
      {
        wood: 500,
        clay: 300,
        iron: 200,
        wheat: 500,
      },
      nextEvent.starts_at,
    );

    resolveEvent(database, nextEvent.id);

    expect(
      database.selectValue({
        sql: "SELECT JSON_EXTRACT(meta, '$.resources.wood') FROM events WHERE type = 'resourceTransfer';",
        schema: z.number(),
      }),
    ).toBe(100);

    expect(getVillageResources(database, source.tileId)).toStrictEqual({
      wood: 400,
      clay: 300,
      iron: 200,
      wheat: 500,
    });
  });

  test('tradeRoute counts busy merchants and skips departures that would use reserved merchants', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events;' });
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    const source = getTestVillage(database);
    const target = createTestVillage(database, 'Busy Route Target', {
      resourceSite: { updatedAt: NOW },
    });

    setTestBuildingLevel(database, source.id, 'MARKETPLACE', 2, 32);
    setTestVillageResources(
      database,
      source.tileId,
      {
        wood: 500,
        clay: 500,
        iron: 500,
        wheat: 500,
      },
      NOW,
    );

    insertEvents(database, [
      createResourceTransferEventMock({
        villageId: source.id,
        targetVillageId: source.id,
        originTileId: target.tileId,
        targetTileId: source.tileId,
        startsAt: NOW,
        duration: 7_200_000,
        resources: { wood: 0, clay: 0, iron: 0, wheat: 0 },
        merchantAmount: 1,
      }),
    ]);

    const eventId = insertTradeRoute(
      database,
      source.id,
      target.id,
      { wood: 100, clay: 0, iron: 0, wheat: 0 },
      { wood: 400, clay: 400, iron: 400, wheat: 400 },
      1,
    );

    resolveEvent(database, eventId);

    expect(
      database.selectValue({
        sql: "SELECT COUNT(*) FROM events WHERE type = 'resourceTransfer';",
        schema: z.number(),
      }),
    ).toBe(1);

    expect(getVillageResources(database, source.tileId)).toStrictEqual({
      wood: 500,
      clay: 500,
      iron: 500,
      wheat: 500,
    });

    expect(
      database.selectValue({
        sql: "SELECT starts_at FROM events WHERE type = 'tradeRoute';",
        schema: z.number(),
      }),
    ).toBe(NOW + 3_600_000);
  });

  test('tradeRoute should schedule the next route when the transfer cannot start', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events;' });
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    const sourceVillage = getTestVillage(database);
    const targetVillage = createTestVillage(
      database,
      'Failed Trade Route Target',
      {
        resourceSite: { updatedAt: NOW },
      },
    );

    const interval = 12 * 60 * 60 * 1000;

    setTestBuildingLevel(database, sourceVillage.id, 'MARKETPLACE', 1, 32);
    setTestVillageResources(
      database,
      sourceVillage.tileId,
      {
        wood: 0,
        clay: 0,
        iron: 0,
        wheat: 0,
      },
      NOW,
    );

    const routeId = database.selectValue({
      sql: `
        INSERT INTO trade_routes (
          village_id,
          target_village_id,
          resources,
          interval,
          starts_at
        )
        VALUES ($source, $target, $resources, $interval, $starts_at)
        RETURNING id;
      `,
      bind: {
        $source: sourceVillage.id,
        $target: targetVillage.id,
        $resources: JSON.stringify({ wood: 100, clay: 0, iron: 0, wheat: 0 }),
        $interval: interval,
        $starts_at: NOW,
      },
      schema: z.number(),
    })!;

    const eventId = insertEventFixture(
      database,
      createTradeRouteEventMock({
        villageId: sourceVillage.id,
        tradeRouteId: routeId,
        startsAt: NOW,
        duration: 0,
      }),
    );

    resolveEvent(database, eventId);

    expect(
      database.selectValue({
        sql: "SELECT COUNT(*) FROM events WHERE type = 'resourceTransfer';",
        schema: z.number(),
      }),
    ).toBe(0);

    const nextTradeRouteStartsAt = database.selectValue({
      sql: "SELECT starts_at FROM events WHERE type = 'tradeRoute';",
      schema: z.number(),
    });

    expect(nextTradeRouteStartsAt).toBe(NOW + interval);

    expect(getVillageResources(database, sourceVillage.tileId)).toStrictEqual({
      wood: 0,
      clay: 0,
      iron: 0,
      wheat: 0,
    });
  });
});
