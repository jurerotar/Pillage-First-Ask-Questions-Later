import { z } from 'zod';
import {
  type ReportDto,
  type ReportListingDto,
  reportDtoSchema,
  reportFilterNameByScope,
  reportListingDtoSchema,
  reportScopeSchema,
} from '@pillage-first/types/dtos/report';
import { buildingIdSchema } from '@pillage-first/types/models/building';
import { reportTagSchema } from '@pillage-first/types/models/report';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { tribeSchema } from '@pillage-first/types/models/tribe';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import {
  deleteReportQuery,
  deleteReportTagsQuery,
  insertReportTagsQuery,
  selectAdventureReportQuery,
  selectBattleReportQuery,
  selectBattleReportSiegeResultsQuery,
  selectGatheringExpeditionReportQuery,
  selectHuntingPartyReportQuery,
  selectMovementReportQuery,
  selectReportListingsQuery,
  selectReportTypeQuery,
  selectScheduledConstructionCancellationReportQuery,
  selectScoutingReportQuery,
  selectTileReportListingsQuery,
  selectTradeReportQuery,
  selectUnitImprovementReportQuery,
  selectUnitResearchReportQuery,
  selectUnreadReportCountQuery,
  selectVillageFoundedReportQuery,
} from '../../queries/report-queries';
import { createController } from '../controller';
import {
  mapAdventureReportRowToDto,
  mapBattleReportRowToDto,
  mapGatheringExpeditionReportRowToDto,
  mapHuntingPartyReportRowToDto,
  mapMovementReportRowToDto,
  mapReportListingRowToDto,
  mapScheduledConstructionCancellationReportRowToDto,
  mapScoutingReportRowToDto,
  mapTradeReportRowToDto,
  mapUnitImprovementReportRowToDto,
  mapUnitResearchReportRowToDto,
  mapVillageFoundedReportRowToDto,
} from './mappers/report-mapper';
import {
  adventureReportRowSchema,
  battleReportRowSchema,
  battleReportSiegeResultRowSchema,
  gatheringExpeditionReportRowSchema,
  getReportListingsRowSchema,
  getReportTypeRowSchema,
  huntingPartyReportRowSchema,
  movementReportRowSchema,
  scheduledConstructionCancellationReportRowSchema,
  scoutingReportRowSchema,
  tradeReportRowSchema,
  unitImprovementReportRowSchema,
  unitResearchReportRowSchema,
  unreadReportCountSchema,
  villageFoundedReportRowSchema,
} from './schemas/report-schemas';

const scoutingDefenderRowSchema = z.strictObject({
  role: z.enum(['defender', 'reinforcement']),
  tileId: tileIdSchema,
  unitId: unitIdSchema,
  amount: z.int(),
  tribe: tribeSchema,
  playerName: z.string(),
  playerSlug: z.string(),
  villageName: villageSchema.shape.name,
  x: z.int(),
  y: z.int(),
});

export const getReports = createController('/reports', {
  summary: 'Get player reports',
  requestParams: {
    query: z.strictObject({
      scope: reportScopeSchema.optional().default('global'),
      villageId: z.coerce.number().optional(),
    }),
  },
  response: z.array(reportListingDtoSchema),
})(({ database, context: { playerId }, query }): ReportListingDto[] => {
  const scope = query.scope ?? 'global';

  const rows = database.selectObjects({
    sql: selectReportListingsQuery,
    bind: {
      $player_id: playerId,
      $village_id: query.villageId ?? null,
      $scope: scope,
      $filter_name: reportFilterNameByScope[scope],
    },
    schema: getReportListingsRowSchema,
  });

  return rows.map(mapReportListingRowToDto);
});

export const getUnreadReportCount = createController('/reports/unread-count', {
  summary: 'Get the count of reports matching the unread report filters',
  response: unreadReportCountSchema,
})(({ database, context: { playerId } }) => {
  return database.selectValue({
    sql: selectUnreadReportCountQuery,
    bind: {
      $player_id: playerId,
      $village_id: null,
      $scope: 'unread',
      $filter_name: reportFilterNameByScope.unread,
    },
    schema: unreadReportCountSchema,
  })!;
});

export const getTileReports = createController('/tiles/:tileId/reports', {
  summary: 'Get the latest player battle and scouting reports targeting a tile',
  requestParams: {
    path: z.strictObject({ tileId: z.coerce.number().pipe(tileIdSchema) }),
  },
  response: z.array(reportListingDtoSchema),
})(
  ({
    database,
    context: { playerId },
    path: { tileId },
  }): ReportListingDto[] => {
    const rows = database.selectObjects({
      sql: selectTileReportListingsQuery,
      bind: { $tile_id: tileId, $player_id: playerId },
      schema: getReportListingsRowSchema,
    });

    return rows.map(mapReportListingRowToDto);
  },
);

export const getReport = createController('/reports/:reportId', {
  summary: 'Get report by id',
  requestParams: {
    path: z.strictObject({
      reportId: z.coerce.number(),
    }),
  },
  response: reportDtoSchema.nullable(),
})(({ database, path: { reportId } }): ReportDto | null => {
  const reportInfo = database.selectObject({
    sql: selectReportTypeQuery,
    bind: { $report_id: reportId },
    schema: getReportTypeRowSchema,
  });

  if (!reportInfo) {
    return null;
  }

  database.exec({
    sql: insertReportTagsQuery,
    bind: {
      $report_ids: JSON.stringify([reportId]),
      $tags: JSON.stringify({ read: true }),
    },
  });

  const bind = { $report_id: reportId };

  if (reportInfo.type === 'battle') {
    const rows = database.selectObjects({
      sql: selectBattleReportQuery,
      bind,
      schema: battleReportRowSchema,
    });

    const siegeResults = database.selectObjects({
      sql: selectBattleReportSiegeResultsQuery,
      bind,
      schema: battleReportSiegeResultRowSchema,
    });

    return mapBattleReportRowToDto(rows, siegeResults);
  }

  if (reportInfo.type === 'adventure') {
    const row = database.selectObject({
      sql: selectAdventureReportQuery,
      bind,
      schema: adventureReportRowSchema,
    })!;

    return mapAdventureReportRowToDto(row);
  }

  if (reportInfo.type === 'movement') {
    const row = database.selectObject({
      sql: selectMovementReportQuery,
      bind,
      schema: movementReportRowSchema,
    })!;

    const movementUnits = database.selectObjects({
      sql: `
        SELECT ui.unit AS unitId, mru.amount
        FROM movement_report_units mru
        JOIN unit_ids ui ON mru.unit_id = ui.id
        WHERE mru.movement_report_id = $movement_report_id;
      `,
      bind: { $movement_report_id: row.movement_id },
      schema: z.strictObject({ unitId: unitIdSchema, amount: z.int() }),
    });

    return mapMovementReportRowToDto(row, movementUnits);
  }

  if (reportInfo.type === 'huntingParty') {
    const row = database.selectObject({
      sql: selectHuntingPartyReportQuery,
      bind,
      schema: huntingPartyReportRowSchema,
    })!;

    const units = database.selectObjects({
      sql: 'SELECT ui.unit AS unitId, hpru.amount FROM hunting_party_report_units hpru JOIN unit_ids ui ON ui.id = hpru.unit_id WHERE hpru.hunting_party_report_id = $report_detail_id;',
      bind: { $report_detail_id: row.expedition_id },
      schema: z.strictObject({ unitId: unitIdSchema, amount: z.int() }),
    });

    return mapHuntingPartyReportRowToDto(row, units);
  }

  if (reportInfo.type === 'gatheringExpedition') {
    const row = database.selectObject({
      sql: selectGatheringExpeditionReportQuery,
      bind,
      schema: gatheringExpeditionReportRowSchema,
    })!;

    const units = database.selectObjects({
      sql: 'SELECT ui.unit AS unitId, geru.amount FROM gathering_expedition_report_units geru JOIN unit_ids ui ON ui.id = geru.unit_id WHERE geru.gathering_expedition_report_id = $report_detail_id;',
      bind: { $report_detail_id: row.expedition_id },
      schema: z.strictObject({ unitId: unitIdSchema, amount: z.int() }),
    });

    return mapGatheringExpeditionReportRowToDto(row, units);
  }

  if (reportInfo.type === 'scouting') {
    const row = database.selectObject({
      sql: selectScoutingReportQuery,
      bind,
      schema: scoutingReportRowSchema,
    })!;

    const attackerUnits = database.selectObjects({
      sql: 'SELECT ui.unit AS unitId, srau.amount_before AS amountBefore, srau.amount_after AS amountAfter FROM scouting_report_attacker_units srau JOIN unit_ids ui ON ui.id = srau.unit_id WHERE srau.scouting_report_id = $id;',
      bind: { $id: row.scouting_id },
      schema: z.strictObject({
        unitId: unitIdSchema,
        amountBefore: z.int(),
        amountAfter: z.int(),
      }),
    });

    if (!row.successful) {
      return mapScoutingReportRowToDto(row, attackerUnits, [], []);
    }

    const units = database.selectObjects({
      sql: `SELECT sru.role, sru.tile_id AS tileId, ui.unit AS unitId, sru.amount,
        ti.tribe, p.name AS playerName, p.slug AS playerSlug,
        v.name AS villageName, t.x, t.y
        FROM scouting_report_units sru
        JOIN unit_ids ui ON ui.id = sru.unit_id
        JOIN tiles t ON t.id = sru.tile_id
        JOIN villages v ON v.tile_id = t.id
        JOIN players p ON p.id = v.player_id
        JOIN tribe_ids ti ON ti.id = p.tribe_id
        WHERE sru.scouting_report_id = $id;`,
      bind: { $id: row.scouting_id },
      schema: scoutingDefenderRowSchema,
    });

    const structures = database.selectObjects({
      sql: 'SELECT bi.building AS buildingId, srs.level FROM scouting_report_structures srs JOIN building_ids bi ON bi.id = srs.building_id WHERE srs.scouting_report_id = $id;',
      bind: { $id: row.scouting_id },
      schema: z.strictObject({ buildingId: buildingIdSchema, level: z.int() }),
    });

    return mapScoutingReportRowToDto(row, attackerUnits, units, structures);
  }

  if (reportInfo.type === 'unitResearch') {
    const row = database.selectObject({
      sql: selectUnitResearchReportQuery,
      bind,
      schema: unitResearchReportRowSchema,
    })!;

    return mapUnitResearchReportRowToDto(row);
  }

  if (reportInfo.type === 'unitImprovement') {
    const row = database.selectObject({
      sql: selectUnitImprovementReportQuery,
      bind,
      schema: unitImprovementReportRowSchema,
    })!;

    return mapUnitImprovementReportRowToDto(row);
  }

  if (reportInfo.type === 'villageFounded') {
    const row = database.selectObject({
      sql: selectVillageFoundedReportQuery,
      bind,
      schema: villageFoundedReportRowSchema,
    })!;

    return mapVillageFoundedReportRowToDto(row);
  }

  if (reportInfo.type === 'scheduledConstructionCancellation') {
    const row = database.selectObject({
      sql: selectScheduledConstructionCancellationReportQuery,
      bind,
      schema: scheduledConstructionCancellationReportRowSchema,
    })!;

    return mapScheduledConstructionCancellationReportRowToDto(row);
  }

  if (reportInfo.type === 'trade') {
    const row = database.selectObject({
      sql: selectTradeReportQuery,
      bind,
      schema: tradeReportRowSchema,
    })!;

    return mapTradeReportRowToDto(row);
  }

  throw new Error(`Unsupported report type: ${reportInfo.type}`);
});

export const updateReports = createController('/reports', 'patch', {
  summary: 'Update reports',
  requestBody: z.strictObject({
    reportIds: z.array(z.int()).min(1),
    tags: z
      .partialRecord(reportTagSchema, z.boolean())
      .refine(
        (tags) => Object.keys(tags).length > 0,
        'No tag updates provided',
      ),
  }),
})(({ database, body: { reportIds, tags } }) => {
  const bind = {
    $report_ids: JSON.stringify(reportIds),
    $tags: JSON.stringify(tags),
  };

  database.transaction(() => {
    database.exec({ sql: insertReportTagsQuery, bind });
    database.exec({ sql: deleteReportTagsQuery, bind });
  });
});

export const deleteReports = createController('/reports', 'delete', {
  summary: 'Delete reports',
  requestBody: z.array(z.int()),
})(({ database, body }) => {
  database.exec({
    sql: deleteReportQuery,
    bind: {
      $report_ids: JSON.stringify(body),
    },
  });
});
