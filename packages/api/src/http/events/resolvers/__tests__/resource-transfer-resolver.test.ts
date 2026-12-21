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
import { createResourceTransferEventMock } from '@pillage-first/mocks/event';
import {
  reportOutcomeSchema,
  reportTypeSchema,
} from '@pillage-first/types/models/report';
import { resourcesSchema } from '@pillage-first/types/models/resource';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { selectVillageMerchantStatsByVillageIdQuery } from '../../../../queries/marketplace-queries';
import {
  getCreationRules,
  getDatabaseChangeCount,
  insertEventFixture,
} from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { getVillageMerchantStats } from '../../../../utils/marketplace';
import { resolveEvent } from '../../resolve-event';
import { resetSchedulerForTesting } from '../../scheduler/scheduler';
import { getVillageResources, NOW } from './marketplace-helpers';

describe('creation validation', () => {
  const createOutgoingTransfer = (
    database: Awaited<ReturnType<typeof prepareTestDatabase>>,
    playerId: number = PLAYER_ID,
  ) => {
    const source = getTestVillage(database);
    setTestBuildingLevel(database, source.id, 'MARKETPLACE', 2, 32);
    const target = createTestVillage(database, 'Transfer target', { playerId });

    return createResourceTransferEventMock({
      villageId: source.id,
      originTileId: source.tileId,
      targetVillageId: target.id,
      targetTileId: target.tileId,
      resources: { wood: 1, clay: 0, iron: 0, wheat: 0 },
      merchantAmount: 1,
    });
  };

  test('allows exactly one merchant load split across resources', async () => {
    using database = await prepareTestDatabase();

    const event = createOutgoingTransfer(database);
    const { merchant } = getVillageMerchantStats(database, event.villageId);
    event.resources.clay = merchant.merchantCapacity - 1;

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('allows a transfer using every available merchant', async () => {
    using database = await prepareTestDatabase();

    const event = createOutgoingTransfer(database);
    const { merchant } = getVillageMerchantStats(database, event.villageId);
    event.resources.wood = merchant.merchantCapacity + 1;
    event.merchantAmount = 2;

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('rejects an incorrect merchant count without charging or scheduling a transfer', async () => {
    using database = await prepareTestDatabase();

    const event = createOutgoingTransfer(database);
    const before = getDatabaseChangeCount(database);

    expect(() =>
      createEvents<'resourceTransfer'>(database, {
        type: 'resourceTransfer',
        villageId: event.villageId,
        originTileId: event.originTileId,
        targetVillageId: event.targetVillageId,
        targetTileId: event.targetTileId,
        resources: event.resources,
        merchantAmount: 2,
        repeatRemaining: event.repeatRemaining,
        repeatResources: event.repeatResources,
      }),
    ).toThrow('Invalid merchant amount');
    expect(getDatabaseChangeCount(database)).toBe(before);
  });

  test('allows a transfer between two villages owned by the player', async () => {
    using database = await prepareTestDatabase();

    const event = createOutgoingTransfer(database);

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('rejects a missing target village', async () => {
    using database = await prepareTestDatabase();

    const event = createOutgoingTransfer(database);
    event.targetVillageId = -1;
    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual([
      'Target village does not exist or does not belong to player',
    ]);
  });

  test('rejects a transfer to another player’s village', async () => {
    using database = await prepareTestDatabase();

    const playerId = database.selectValue({
      sql: 'SELECT id FROM players WHERE id != $player_id LIMIT 1;',
      bind: { $player_id: PLAYER_ID },
      schema: z.number(),
    })!;
    const event = createOutgoingTransfer(database, playerId);

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual([
      'Target village does not exist or does not belong to player',
    ]);
  });

  test('rejects a target tile outside the target village', async () => {
    using database = await prepareTestDatabase();

    const event = createOutgoingTransfer(database);
    event.targetTileId = event.originTileId;
    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Target tile does not belong to target village']);
  });

  test('rejects a transfer to the source village', async () => {
    using database = await prepareTestDatabase();

    const event = createOutgoingTransfer(database);
    event.targetVillageId = event.villageId;
    event.targetTileId = event.originTileId;
    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Target village must be different from source village']);
  });

  test('rejects an origin tile outside the source village', async () => {
    using database = await prepareTestDatabase();

    const event = createOutgoingTransfer(database);
    event.originTileId = event.targetTileId;
    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Origin tile does not belong to source village']);
  });

  test('rejects an incorrect merchant count', async () => {
    using database = await prepareTestDatabase();

    const event = createOutgoingTransfer(database);
    event.merchantAmount = 2;
    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Invalid merchant amount']);
  });

  test('rejects a transfer requiring more merchants than are available', async () => {
    using database = await prepareTestDatabase();

    const event = createOutgoingTransfer(database);
    const { merchant } = getVillageMerchantStats(database, event.villageId);
    event.resources.wood = 2 * merchant.merchantCapacity + 1;
    event.merchantAmount = 3;
    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Not enough free merchants']);
  });

  const createMerchantReturn = (
    database: Awaited<ReturnType<typeof prepareTestDatabase>>,
  ) => {
    const source = getTestVillage(database);

    return createResourceTransferEventMock({
      villageId: source.id,
      targetVillageId: source.id,
      targetTileId: source.tileId,
      resources: { wood: 0, clay: 0, iron: 0, wheat: 0 },
      merchantAmount: 1,
    });
  };

  const validateMerchantReturn = (
    database: Awaited<ReturnType<typeof prepareTestDatabase>>,
    event: ReturnType<typeof createMerchantReturn>,
    expectedReads: number,
  ) => {
    database.exec({ sql: 'PRAGMA query_only = ON;' });

    using selectObject = vi.spyOn(database, 'selectObject');
    const errors = getCreationRules(database, event).validate(Date.now());

    expect(selectObject).toHaveBeenCalledTimes(expectedReads);
    expect(selectObject).not.toHaveBeenCalledWith(
      expect.objectContaining({
        sql: selectVillageMerchantStatsByVillageIdQuery,
      }),
    );
    return errors;
  };

  test('allows merchants to return to their source village', async () => {
    using database = await prepareTestDatabase();

    const event = createMerchantReturn(database);

    expect(validateMerchantReturn(database, event, 1)).toStrictEqual([]);
  });

  test('rejects a merchant return when the source village is missing', async () => {
    using database = await prepareTestDatabase();

    const event = createMerchantReturn(database);
    event.villageId = -1;
    event.targetVillageId = -1;

    expect(validateMerchantReturn(database, event, 1)).toStrictEqual([
      'Target village does not exist or does not belong to player',
    ]);
  });

  test('rejects a merchant return with a missing target', async () => {
    using database = await prepareTestDatabase();

    const event = createMerchantReturn(database);
    event.targetVillageId = -1;

    expect(validateMerchantReturn(database, event, 0)).toStrictEqual([
      'Merchant return must target the source village',
    ]);
  });

  test('rejects a merchant return to a foreign village', async () => {
    using database = await prepareTestDatabase();

    const event = createMerchantReturn(database);
    const playerId = database.selectValue({
      sql: 'SELECT id FROM players WHERE id != $player_id LIMIT 1;',
      bind: { $player_id: PLAYER_ID },
      schema: z.number(),
    })!;
    const target = createTestVillage(database, 'Return validation target', {
      playerId,
    });

    event.targetVillageId = target.id;
    event.targetTileId = target.tileId;

    expect(validateMerchantReturn(database, event, 0)).toStrictEqual([
      'Merchant return must target the source village',
    ]);
  });

  test('rejects a merchant return to the wrong tile', async () => {
    using database = await prepareTestDatabase();

    const event = createMerchantReturn(database);
    event.targetTileId += 1;

    expect(validateMerchantReturn(database, event, 1)).toStrictEqual([
      'Merchant return target tile must be source village',
    ]);
  });

  test('rejects a merchant return to another village owned by the player', async () => {
    using database = await prepareTestDatabase();

    const event = createMerchantReturn(database);
    const target = createTestVillage(database, 'Return validation target');

    event.targetVillageId = target.id;
    event.targetTileId = target.tileId;

    expect(validateMerchantReturn(database, event, 0)).toStrictEqual([
      'Merchant return must target the source village',
    ]);
  });
});

describe('resource transfer', () => {
  afterEach(() => {
    resetSchedulerForTesting();
    vi.useRealTimers();
  });

  test('resourceTransfer should add resources to target and create a zero-resource return transfer', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events;' });
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    const sourceVillage = getTestVillage(database);
    const targetVillage = createTestVillage(database, 'Resolver Target', {
      resourceSite: { updatedAt: NOW },
    });

    const resolvesAt = NOW + 5000;

    setTestVillageResources(
      database,
      targetVillage.tileId,
      { wood: 200, clay: 200, iron: 200, wheat: 200 },
      resolvesAt,
    );

    const eventId = insertEventFixture(
      database,
      createResourceTransferEventMock({
        villageId: sourceVillage.id,
        targetVillageId: targetVillage.id,
        originTileId: sourceVillage.tileId,
        targetTileId: targetVillage.tileId,
        startsAt: NOW,
        duration: 5000,
        merchantAmount: 1,
      }),
    );

    resolveEvent(database, eventId);

    expect(getVillageResources(database, targetVillage.tileId)).toStrictEqual({
      wood: 300,
      clay: 250,
      iron: 225,
      wheat: 210,
    });

    const tradeReport = database.selectObject({
      sql: `
        SELECT
          r.id AS report_id,
          r.village_id,
          r.timestamp,
          rti.report_type,
          roi.report_outcome,
          tr.origin_tile_id,
          tr.target_tile_id,
          tr.wood,
          tr.clay,
          tr.iron,
          tr.wheat
        FROM reports r
        JOIN report_type_ids rti ON rti.id = r.type_id
        JOIN report_outcome_ids roi ON roi.id = r.report_outcome_id
        JOIN trade_reports tr ON r.id = tr.report_id
        WHERE r.village_id = $village_id;
      `,
      bind: { $village_id: targetVillage.id },
      schema: z.strictObject({
        report_id: z.number(),
        village_id: z.number(),
        timestamp: z.number(),
        report_type: reportTypeSchema,
        report_outcome: reportOutcomeSchema,
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
        ...resourcesSchema.shape,
      }),
    })!;

    expect(tradeReport).toMatchObject({
      village_id: targetVillage.id,
      timestamp: resolvesAt,
      report_type: 'trade',
      report_outcome: 'incomingMerchantsArrived',
      origin_tile_id: sourceVillage.tileId,
      target_tile_id: targetVillage.tileId,
      wood: 100,
      clay: 50,
      iron: 25,
      wheat: 10,
    });

    expect(
      database.selectValue({
        sql: `
          SELECT COUNT(*)
          FROM reports r
          JOIN trade_reports tr ON tr.report_id = r.id
          WHERE tr.origin_tile_id = $origin_tile_id
            AND tr.target_tile_id = $target_tile_id;
        `,
        bind: {
          $origin_tile_id: sourceVillage.tileId,
          $target_tile_id: targetVillage.tileId,
        },
        schema: z.number(),
      }),
    ).toBe(1);

    database.exec({
      sql: 'DELETE FROM reports WHERE id = $report_id;',
      bind: { $report_id: tradeReport.report_id },
    });

    expect(
      database.selectValue({
        sql: 'SELECT COUNT(*) FROM trade_reports WHERE report_id = $report_id;',
        bind: { $report_id: tradeReport.report_id },
        schema: z.number(),
      }),
    ).toBe(0);

    const transferCount = database.selectValue({
      sql: "SELECT COUNT(*) FROM events WHERE type = 'resourceTransfer';",
      schema: z.number(),
    });

    const returnEvent = database.selectObject({
      sql: `
        SELECT
          starts_at,
          duration,
          village_id,
          JSON_EXTRACT(meta, '$.targetVillageId') AS target_village_id,
          JSON_EXTRACT(meta, '$.originTileId') AS origin_tile_id,
          JSON_EXTRACT(meta, '$.targetTileId') AS target_tile_id,
          JSON_EXTRACT(meta, '$.resources.wood') AS wood,
          JSON_EXTRACT(meta, '$.resources.clay') AS clay,
          JSON_EXTRACT(meta, '$.resources.iron') AS iron,
          JSON_EXTRACT(meta, '$.resources.wheat') AS wheat,
          JSON_EXTRACT(meta, '$.merchantAmount') AS merchant_amount
        FROM events
        WHERE type = 'resourceTransfer';
      `,
      schema: z.strictObject({
        starts_at: z.number(),
        duration: z.number(),
        village_id: z.number(),
        target_village_id: z.number(),
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
        ...resourcesSchema.shape,
        merchant_amount: z.number(),
      }),
    })!;

    expect(transferCount).toBe(1);

    expect(returnEvent).toMatchObject({
      starts_at: resolvesAt,
      village_id: sourceVillage.id,
      target_village_id: sourceVillage.id,
      origin_tile_id: targetVillage.tileId,
      target_tile_id: sourceVillage.tileId,
      merchant_amount: 1,
      wood: 0,
      clay: 0,
      iron: 0,
      wheat: 0,
    });

    expect(returnEvent.duration).toBeGreaterThan(0);
  });

  test('zero-resource resourceTransfer should resolve without changing resources', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events;' });

    const sourceVillage = getTestVillage(database);
    const targetVillage = createTestVillage(database, 'Noop Return Target', {
      resourceSite: { updatedAt: NOW },
    });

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

    const eventId = insertEventFixture(
      database,
      createResourceTransferEventMock({
        villageId: sourceVillage.id,
        targetVillageId: sourceVillage.id,
        originTileId: targetVillage.tileId,
        targetTileId: sourceVillage.tileId,
        startsAt: NOW,
        duration: 5000,
        merchantAmount: 1,
        resources: { wood: 0, clay: 0, iron: 0, wheat: 0 },
      }),
    );

    resolveEvent(database, eventId);

    expect(getVillageResources(database, sourceVillage.tileId)).toStrictEqual({
      wood: 500,
      clay: 500,
      iron: 500,
      wheat: 500,
    });

    expect(
      database.selectValue({
        sql: "SELECT COUNT(*) FROM events WHERE type = 'resourceTransfer';",
        schema: z.number(),
      }),
    ).toBe(0);
  });

  test('returning repeated resourceTransfer should start the next transfer', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events;' });
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    const sourceVillage = getTestVillage(database);
    const targetVillage = createTestVillage(database, 'Repeat Target', {
      resourceSite: { updatedAt: NOW },
    });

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

    const eventId = insertEventFixture(
      database,
      createResourceTransferEventMock({
        villageId: sourceVillage.id,
        targetVillageId: sourceVillage.id,
        originTileId: targetVillage.tileId,
        targetTileId: sourceVillage.tileId,
        startsAt: NOW,
        duration: 5000,
        merchantAmount: 1,
        resources: { wood: 0, clay: 0, iron: 0, wheat: 0 },
        repeatRemaining: 2,
        repeatResources: { wood: 100, clay: 50, iron: 25, wheat: 10 },
      }),
    );

    resolveEvent(database, eventId);

    const nextTransfer = database.selectObject({
      sql: `
        SELECT
          starts_at,
          village_id,
          JSON_EXTRACT(meta, '$.targetVillageId') AS target_village_id,
          JSON_EXTRACT(meta, '$.originTileId') AS origin_tile_id,
          JSON_EXTRACT(meta, '$.targetTileId') AS target_tile_id,
          JSON_EXTRACT(meta, '$.resources.wood') AS wood,
          JSON_EXTRACT(meta, '$.resources.clay') AS clay,
          JSON_EXTRACT(meta, '$.resources.iron') AS iron,
          JSON_EXTRACT(meta, '$.resources.wheat') AS wheat,
          JSON_EXTRACT(meta, '$.merchantAmount') AS merchant_amount,
          JSON_EXTRACT(meta, '$.repeatRemaining') AS repeat_remaining,
          JSON_EXTRACT(meta, '$.repeatResources.wood') AS repeat_wood
        FROM events
        WHERE type = 'resourceTransfer';
      `,
      schema: z.strictObject({
        starts_at: z.number(),
        village_id: z.number(),
        target_village_id: z.number(),
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
        ...resourcesSchema.shape,
        merchant_amount: z.number(),
        repeat_remaining: z.number(),
        repeat_wood: resourcesSchema.shape.wood,
      }),
    })!;

    expect(nextTransfer).toMatchObject({
      starts_at: NOW + 5000,
      village_id: sourceVillage.id,
      target_village_id: targetVillage.id,
      origin_tile_id: sourceVillage.tileId,
      target_tile_id: targetVillage.tileId,
      wood: 100,
      clay: 50,
      iron: 25,
      wheat: 10,
      merchant_amount: 1,
      repeat_remaining: 1,
      repeat_wood: 100,
    });

    expect(getVillageResources(database, sourceVillage.tileId)).toStrictEqual({
      wood: 400,
      clay: 450,
      iron: 475,
      wheat: 490,
    });
  });

  test('returning repeated resourceTransfer should stop when resources are missing', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events;' });
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    const sourceVillage = getTestVillage(database);
    const targetVillage = createTestVillage(database, 'Missing Repeat Target', {
      resourceSite: { updatedAt: NOW },
    });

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

    const eventId = insertEventFixture(
      database,
      createResourceTransferEventMock({
        villageId: sourceVillage.id,
        targetVillageId: sourceVillage.id,
        originTileId: targetVillage.tileId,
        targetTileId: sourceVillage.tileId,
        startsAt: NOW,
        duration: 5000,
        merchantAmount: 1,
        resources: { wood: 0, clay: 0, iron: 0, wheat: 0 },
        repeatRemaining: 2,
        repeatResources: { wood: 100, clay: 0, iron: 0, wheat: 0 },
      }),
    );

    resolveEvent(database, eventId);

    expect(
      database.selectValue({
        sql: "SELECT COUNT(*) FROM events WHERE type = 'resourceTransfer';",
        schema: z.number(),
      }),
    ).toBe(0);

    expect(getVillageResources(database, sourceVillage.tileId)).toStrictEqual({
      wood: 0,
      clay: 0,
      iron: 0,
      wheat: 0,
    });
  });
});
