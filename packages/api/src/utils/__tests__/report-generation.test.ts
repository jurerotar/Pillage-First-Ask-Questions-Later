import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import { prepareTestDatabase } from '@pillage-first/api/testing';
import {
  type ReportOutcome,
  type ReportType,
  reportTypeSchema,
} from '@pillage-first/types/models/report';
import {
  integerVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';
import { createControllerArgs } from '../../http/controllers/__tests__/utils/controller-args';
import { getUnreadReportCount } from '../../http/controllers/report-controllers';
import {
  getReportGenerationSettings,
  updateReportGenerationSettings,
} from '../../http/controllers/report-generation-controllers';
import {
  type CreateNewBattleReport,
  insertBattleReport,
  insertBattleReports,
  insertGatheringExpeditionReport,
  insertReport,
  insertTradeReport,
  insertUnitResearchReport,
} from '../report';

describe('report generation settings', () => {
  test('skips battle reports when disabled and resumes when re-enabled', async () => {
    using database = await prepareTestDatabase();

    const [origin, target] = database.selectObjects({
      sql: 'SELECT id, tile_id, player_id FROM villages GROUP BY player_id ORDER BY MIN(id) LIMIT 2;',
      schema: z.strictObject({
        id: integerVillageIdSchema,
        tile_id: z.int(),
        player_id: villageSchema.shape.playerId.int(),
      }),
    });

    const participant = (village: typeof origin) => ({
      playerId: village.player_id,
      tileId: village.tile_id,
      hero: null,
      units: [],
    });

    const input: CreateNewBattleReport = {
      villageId: origin.id,
      timestamp: 200,
      outcome: 'attackerNoLoss',
      originTileId: origin.tile_id,
      targetTileId: target.tile_id,
      isRaid: false,
      loot: [0, 0, 0, 0],
      attackerPoints: 0,
      defenderPoints: 0,
      loyaltyBefore: null,
      loyaltyAfter: null,
      conquest: null,
      villageDestroyed: false,
      trapsDestroyed: 0,
      rescuedUnits: [],
      capturedAnimals: [],
      stolenItems: [],
      siegeResults: [],
      reinforcements: [],
      attacker: participant(origin),
      defender: participant(target),
    };

    expect(insertBattleReport(database, input)).toBeDefined();

    const counts = () =>
      database.selectObject({
        sql: `
          SELECT
            (SELECT COUNT(*) FROM reports) AS reports,
            (SELECT COUNT(*) FROM battle_reports) AS battles,
            (SELECT COUNT(*) FROM battle_report_participants) AS participants;
        `,
        schema: z.strictObject({
          reports: z.int(),
          battles: z.int(),
          participants: z.int(),
        }),
      });

    const countBefore = counts();

    updateReportGenerationSettings(
      database,
      createControllerArgs<'/me/report-generation', 'patch'>({
        context: { playerId: origin.player_id },
        body: { disabledFilters: ['battle'] },
      }),
    );

    expect(insertBattleReport(database, input)).toBeUndefined();
    expect(counts()).toEqual(countBefore);

    const sendBattleReports = () =>
      insertBattleReports(database, input, {
        villageId: target.id,
        outcome: 'defenderNoLoss',
      });

    expect(sendBattleReports()).toEqual([]);
    expect(counts()).toEqual(countBefore);

    updateReportGenerationSettings(
      database,
      createControllerArgs<'/me/report-generation', 'patch'>({
        context: { playerId: origin.player_id },
        body: { disabledFilters: [] },
      }),
    );

    const unread = () =>
      getUnreadReportCount(
        database,
        createControllerArgs<'/reports/unread-count'>({}),
      );
    const unreadBefore = unread();
    expect(sendBattleReports()).toHaveLength(1);
    expect(unread()).toBe(unreadBefore + 1);

    // Swap factions to verify the defender receives the report regardless of player ID.
    database.exec({
      sql: `
        UPDATE players AS recipient SET faction_id = other.faction_id
        FROM players AS other
        WHERE (recipient.id = $origin AND other.id = $target)
           OR (recipient.id = $target AND other.id = $origin)
      `,
      bind: { $origin: origin.player_id, $target: target.player_id },
    });
    const reportIds = sendBattleReports();
    expect(reportIds).toHaveLength(1);
    expect(
      database.selectValue({
        sql: 'SELECT village_id FROM reports r JOIN battle_reports b ON b.report_id = r.id WHERE r.id = $report',
        bind: { $report: reportIds[0] },
        schema: integerVillageIdSchema,
      }),
    ).toBe(target.id);
  });

  test.each([
    'attackerNoLoss',
    'defenderNoLoss',
    'scoutAttackerNoLoss',
    'scoutDefenderNoLoss',
  ] as const)(
    'suppresses loss-free outcome %s while allowing losses',
    async (outcome) => {
      using database = await prepareTestDatabase();

      updateReportGenerationSettings(
        database,
        createControllerArgs<'/me/report-generation', 'patch'>({
          body: { disabledFilters: ['noLoss'] },
        }),
      );

      const input = {
        villageId: 1,
        timestamp: 100,
        type: outcome.startsWith('scout')
          ? ('scouting' as const)
          : ('battle' as const),
        tags: [],
      };

      expect(insertReport(database, { ...input, outcome })).toBeUndefined();

      expect(
        insertReport(database, {
          ...input,
          outcome: outcome.startsWith('scout')
            ? 'scoutAttackerSomeLoss'
            : 'attackerSomeLoss',
        }),
      ).toBeDefined();
    },
  );

  test('suppresses own village trades but allows trades with other players', async () => {
    using database = await prepareTestDatabase();

    const origin = database.selectObject({
      sql: 'SELECT id, tile_id FROM villages WHERE player_id = 1 LIMIT 1;',
      schema: z.object({ id: integerVillageIdSchema, tile_id: z.int() }),
    })!;

    const target = database.selectObject({
      sql: 'SELECT id, tile_id, player_id FROM villages WHERE player_id != 1 LIMIT 1;',
      schema: z.object({
        id: integerVillageIdSchema,
        tile_id: z.int(),
        player_id: villageSchema.shape.playerId.int(),
      }),
    })!;

    const trade = {
      villageId: origin.id,
      timestamp: 100,
      originTileId: origin.tile_id,
      targetTileId: target.tile_id,
      resources: { wood: 10, clay: 0, iron: 0, wheat: 0 },
      outcome: 'outgoingMerchantsArrived' as const,
    };

    updateReportGenerationSettings(
      database,
      createControllerArgs<'/me/report-generation', 'patch'>({
        body: { disabledFilters: ['ownTrades'] },
      }),
    );

    expect(insertTradeReport(database, trade)).toBeDefined();

    database.exec({
      sql: 'UPDATE villages SET player_id = 1 WHERE id = $id;',
      bind: { $id: target.id },
    });

    expect(insertTradeReport(database, trade)).toBeUndefined();

    updateReportGenerationSettings(
      database,
      createControllerArgs<'/me/report-generation', 'patch'>({
        body: { disabledFilters: [] },
      }),
    );

    expect(insertTradeReport(database, trade)).toBeDefined();
  });

  const outcomeByType = {
    battle: 'attackerNoLoss',
    adventure: 'heroAdventure',
    trade: 'outgoingMerchantsArrived',
    movement: 'troopMovement',
    huntingParty: 'huntingParty',
    gatheringExpedition: 'gatheringExpedition',
    scouting: 'scoutAttackerNoLoss',
    unitResearch: 'unitResearched',
    unitImprovement: 'unitImproved',
    villageFounded: 'villageFounded',
    scheduledConstructionCancellation: 'scheduledConstructionCancelled',
  } as const satisfies Record<ReportType, ReportOutcome>;

  test.each(reportTypeSchema.options)(
    'suppresses %s when disabled',
    async (type) => {
      using database = await prepareTestDatabase();

      const input = {
        villageId: 1,
        timestamp: 100,
        type,
        outcome: outcomeByType[type],
        tags: ['read' as const],
      };

      const existingId = insertReport(database, input);

      expect(existingId).toBeDefined();

      updateReportGenerationSettings(
        database,
        createControllerArgs<'/me/report-generation', 'patch'>({
          body: { disabledFilters: [type, type] },
        }),
      );

      expect(
        getReportGenerationSettings(
          database,
          createControllerArgs<'/me/report-generation'>({}),
        ),
      ).toEqual([type]);

      expect(insertReport(database, input)).toBeUndefined();

      // Existing reports survive, but NPC villages never receive reports.
      expect(
        database.selectValue({
          sql: 'SELECT id FROM reports WHERE id = $id;',
          bind: { $id: existingId },
          schema: z.int(),
        }),
      ).toBe(existingId);

      const otherVillageId = database.selectValue({
        sql: 'SELECT id FROM villages WHERE player_id != 1 LIMIT 1;',
        schema: integerVillageIdSchema,
      })!;

      expect(
        insertReport(database, { ...input, villageId: otherVillageId }),
      ).toBeUndefined();

      updateReportGenerationSettings(
        database,
        createControllerArgs<'/me/report-generation', 'patch'>({
          body: { disabledFilters: [] },
        }),
      );

      expect(insertReport(database, input)).toBeDefined();
    },
  );

  test('suppresses research and gathering reports while leaving other types enabled', async () => {
    using database = await prepareTestDatabase();

    const village = database.selectObject({
      sql: 'SELECT id, tile_id, player_id FROM villages WHERE player_id = 1 ORDER BY id LIMIT 1;',
      schema: z.strictObject({
        id: integerVillageIdSchema,
        tile_id: z.int(),
        player_id: villageSchema.shape.playerId.int(),
      }),
    })!;

    const tribeId = database.selectValue({
      sql: 'SELECT tribe_id FROM players WHERE id = $player_id;',
      bind: { $player_id: village.player_id },
      schema: z.int(),
    })!;

    updateReportGenerationSettings(
      database,
      createControllerArgs<'/me/report-generation', 'patch'>({
        body: { disabledFilters: ['unitResearch', 'gatheringExpedition'] },
      }),
    );

    expect(
      insertUnitResearchReport(database, {
        villageId: village.id,
        timestamp: 100,
        unitId: 'LEGIONNAIRE',
      }),
    ).toBeUndefined();
    expect(
      insertGatheringExpeditionReport(database, {
        villageId: village.id,
        timestamp: 100,
        villageTileId: village.tile_id,
        tribeId,
        loot: [1, 2, 3, 4],
        units: { LEGIONNAIRE: 10 },
      }),
    ).toBeUndefined();

    expect(
      insertReport(database, {
        villageId: 1,
        timestamp: 100,
        type: 'adventure',
        outcome: 'heroAdventure',
        tags: [],
      }),
    ).toBeDefined();
  });
});
