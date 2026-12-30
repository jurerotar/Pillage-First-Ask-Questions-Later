import { z } from 'zod';
import type { Building } from '@pillage-first/types/models/building';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import type {
  AdventureReport,
  BaseReport,
  ReportOutcome,
  ScheduledConstructionCancellationReason,
  ScheduledConstructionCancellationReasonDetail,
} from '@pillage-first/types/models/report';
import {
  baseReportSchema,
  movementReportSchema,
  scoutingReportSchema,
} from '@pillage-first/types/models/report';
import type { Resources } from '@pillage-first/types/models/resource';
import type { Tribe } from '@pillage-first/types/models/tribe';
import type { TroopAmounts } from '@pillage-first/types/models/troop';
import type { NatureUnitId, UnitId } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  battleReportParticipantIdSchema,
  createNewBattleReportSchema,
} from '../http/controllers/schemas/report-schemas';
import {
  insertBattleReportRecipientsQuery,
  insertReportQuery,
  insertTradeReportQuery,
} from '../queries/report-queries';

const reportRowIdSchema = z.int();
const conquestTargetSchema = z.enum(['village', 'oasis']);

export type CreateNewReport = Pick<
  BaseReport,
  'villageId' | 'timestamp' | 'type' | 'outcome' | 'tags'
>;

type CreateNewTradeReport = Pick<CreateNewReport, 'villageId' | 'timestamp'> & {
  outcome: Extract<
    ReportOutcome,
    'incomingMerchantsArrived' | 'outgoingMerchantsArrived'
  >;
  originTileId: number;
  targetTileId: number;
  resources: Resources;
};

export type CreateNewAdventureReport = Pick<
  CreateNewReport,
  'villageId' | 'timestamp'
> &
  Pick<
    AdventureReport,
    'adventureId' | 'itemId' | 'itemAmount' | 'healthBefore' | 'healthAfter'
  >;

export type CreateNewGatheringExpeditionReport = Pick<
  CreateNewReport,
  'villageId' | 'timestamp'
> & {
  villageTileId: number;
  tribeId: number;
  loot: number[];
  units: TroopAmounts;
};

export type CreateNewAnimalCaptureReport = Pick<
  CreateNewReport,
  'villageId' | 'timestamp'
> & {
  villageTileId: number;
  animals: { unitId: NatureUnitId; amount: number }[];
};

export type CreateNewUnitResearchReport = Pick<
  CreateNewReport,
  'villageId' | 'timestamp'
> & {
  unitId: UnitId;
};

export type CreateNewUnitImprovementReport = Pick<
  CreateNewReport,
  'villageId' | 'timestamp'
> & {
  unitId: UnitId;
  level: number;
};

export type CreateNewVillageFoundedReport = Pick<
  CreateNewReport,
  'villageId' | 'timestamp'
> & {
  originTileId: number;
  targetTileId: number;
};

export type CreateNewScheduledConstructionCancellationReport = Pick<
  CreateNewReport,
  'villageId' | 'timestamp'
> & {
  buildingId: Building['id'];
  buildingFieldId: BuildingField['id'];
  level: number;
  reason: ScheduledConstructionCancellationReason;
  reasonDetail: ScheduledConstructionCancellationReasonDetail;
};

type CreateNewScoutingReport = Pick<
  CreateNewReport,
  'villageId' | 'timestamp' | 'outcome'
> & {
  originTileId: number;
  targetTileId: number;
  targetPlayerId: number | null;
  perspective: 'attacker' | 'defender';
  successful: boolean;
  target: 'resources' | 'defensiveStructures';
  attacker: {
    tribe: Tribe;
    units: {
      unitId: UnitId;
      amountBefore: number;
      amountAfter: number;
    }[];
  };
  defender: {
    tribe: Tribe;
    units: { unitId: UnitId; amount: number }[];
    reinforcements?: {
      tileId: number;
      tribe: Tribe;
      units: { unitId: UnitId; amount: number }[];
    }[];
  };
  resources?: Resources;
  itemId?: number | null;
  itemAmount?: number | null;
  defensiveStructures?: { buildingId: Building['id']; level: number }[];
};

export type CreateNewBattleReport = z.infer<typeof createNewBattleReportSchema>;

export const insertReport = (
  database: DbFacade,
  report: CreateNewReport,
): number | undefined => {
  const reportId = database.selectValue({
    sql: insertReportQuery,
    bind: {
      $village_id: report.villageId,
      $timestamp: report.timestamp,
      $type: report.type,
      $outcome: report.outcome,
    },
    schema: baseReportSchema.shape.id,
  });

  if (reportId === undefined) {
    return undefined;
  }

  if (report.tags.length > 0) {
    database.exec({
      sql: `
        INSERT INTO report_tags (report_id, report_tag_id)
        SELECT
          $report_id,
          report_tag_ids.id
        FROM
          JSON_EACH($tags)
          JOIN report_tag_ids ON report_tag_ids.tag = json_each.value;
      `,
      bind: {
        $report_id: reportId,
        $tags: JSON.stringify(report.tags),
      },
    });
  }

  return reportId;
};

export const insertAdventureReport = (
  database: DbFacade,
  report: CreateNewAdventureReport,
): number | undefined => {
  const reportId = insertReport(database, {
    villageId: report.villageId,
    timestamp: report.timestamp,
    type: 'adventure',
    outcome: 'heroAdventure',
    tags: [],
  });

  if (reportId === undefined) {
    return undefined;
  }

  database.exec({
    sql: `
      INSERT INTO hero_adventure_reports (
        report_id,
        adventure_id,
        item_id,
        item_amount,
        health_before,
        health_after
      )
      VALUES (
        $report_id,
        $adventure_id,
        $item_id,
        $item_amount,
        $health_before,
        $health_after
      );
    `,
    bind: {
      $report_id: reportId,
      $adventure_id: report.adventureId,
      $item_id: report.itemId,
      $item_amount: report.itemAmount,
      $health_before: report.healthBefore,
      $health_after: report.healthAfter,
    },
  });

  return reportId;
};

export const insertGatheringExpeditionReport = (
  database: DbFacade,
  report: CreateNewGatheringExpeditionReport,
): number | undefined => {
  const reportId = insertReport(database, {
    villageId: report.villageId,
    timestamp: report.timestamp,
    type: 'gatheringExpedition',
    outcome: 'gatheringExpedition',
    tags: [],
  });

  if (reportId === undefined) {
    return undefined;
  }

  const gatheringExpeditionReportId = database.selectValue({
    sql: `
      INSERT INTO gathering_expedition_reports (
        report_id,
        village_tile_id,
        tribe_id,
        loot_wood,
        loot_clay,
        loot_iron,
        loot_wheat
      )
      VALUES (
        $report_id,
        $village_tile_id,
        $tribe_id,
        $loot_wood,
        $loot_clay,
        $loot_iron,
        $loot_wheat
      )
      RETURNING id;
    `,
    bind: {
      $report_id: reportId,
      $village_tile_id: report.villageTileId,
      $tribe_id: report.tribeId,
      $loot_wood: report.loot[0],
      $loot_clay: report.loot[1],
      $loot_iron: report.loot[2],
      $loot_wheat: report.loot[3],
    },
    schema: reportRowIdSchema,
  })!;

  database.exec({
    sql: `
      INSERT INTO gathering_expedition_report_units (
        gathering_expedition_report_id,
        unit_id,
        amount
      )
      SELECT
        $report_detail_id,
        unit_ids.id,
        unit.value
      FROM
        json_each($units) AS unit
        JOIN unit_ids
          ON unit_ids.unit = unit.key;
    `,
    bind: {
      $report_detail_id: gatheringExpeditionReportId,
      $units: JSON.stringify(report.units),
    },
  });

  return reportId;
};

export const insertAnimalCaptureReport = (
  database: DbFacade,
  report: CreateNewAnimalCaptureReport,
): number | undefined => {
  const reportId = insertReport(database, {
    villageId: report.villageId,
    timestamp: report.timestamp,
    type: 'huntingParty',
    outcome: 'huntingParty',
    tags: [],
  });

  if (reportId === undefined) {
    return undefined;
  }

  const huntingPartyReportId = database.selectValue({
    sql: `
      INSERT INTO hunting_party_reports (report_id, village_tile_id)
      VALUES ($report_id, $village_tile_id)
      RETURNING id;
    `,
    bind: {
      $report_id: reportId,
      $village_tile_id: report.villageTileId,
    },
    schema: reportRowIdSchema,
  })!;

  database.exec({
    sql: `
      INSERT INTO hunting_party_report_units (hunting_party_report_id, unit_id, amount)
      SELECT $hunting_party_report_id, u.id, json_extract(animal.value, '$.amount')
      FROM json_each($animals) animal
      JOIN unit_ids u ON u.unit = json_extract(animal.value, '$.unitId');
    `,
    bind: {
      $hunting_party_report_id: huntingPartyReportId,
      $animals: JSON.stringify(report.animals),
    },
  });

  return reportId;
};

export const insertUnitResearchReport = (
  database: DbFacade,
  report: CreateNewUnitResearchReport,
): number | undefined => {
  const reportId = insertReport(database, {
    villageId: report.villageId,
    timestamp: report.timestamp,
    type: 'unitResearch',
    outcome: 'unitResearched',
    tags: [],
  });

  if (reportId === undefined) {
    return undefined;
  }

  database.exec({
    sql: `
      INSERT INTO unit_research_reports (report_id, village_id, unit_id)
      SELECT $report_id, $village_id, id
      FROM unit_ids
      WHERE unit = $unit_id;
    `,
    bind: {
      $report_id: reportId,
      $village_id: report.villageId,
      $unit_id: report.unitId,
    },
  });

  return reportId;
};

export const insertUnitImprovementReport = (
  database: DbFacade,
  report: CreateNewUnitImprovementReport,
): number | undefined => {
  const reportId = insertReport(database, {
    villageId: report.villageId,
    timestamp: report.timestamp,
    type: 'unitImprovement',
    outcome: 'unitImproved',
    tags: [],
  });

  if (reportId === undefined) {
    return undefined;
  }

  database.exec({
    sql: `
      INSERT INTO unit_improvement_reports (
        report_id,
        village_id,
        unit_id,
        level
      )
      SELECT $report_id, $village_id, id, $level
      FROM unit_ids
      WHERE unit = $unit_id;
    `,
    bind: {
      $report_id: reportId,
      $village_id: report.villageId,
      $unit_id: report.unitId,
      $level: report.level,
    },
  });

  return reportId;
};

export const insertVillageFoundedReport = (
  database: DbFacade,
  report: CreateNewVillageFoundedReport,
): number | undefined => {
  const reportId = insertReport(database, {
    villageId: report.villageId,
    timestamp: report.timestamp,
    type: 'villageFounded',
    outcome: 'villageFounded',
    tags: [],
  });

  if (reportId === undefined) {
    return undefined;
  }

  database.exec({
    sql: `
      INSERT INTO village_founding_reports (report_id, origin_tile_id, target_tile_id)
      VALUES ($report_id, $origin_tile_id, $target_tile_id);
    `,
    bind: {
      $report_id: reportId,
      $origin_tile_id: report.originTileId,
      $target_tile_id: report.targetTileId,
    },
  });

  return reportId;
};

export const insertScheduledConstructionCancellationReport = (
  database: DbFacade,
  report: CreateNewScheduledConstructionCancellationReport,
): number | undefined => {
  const reportId = insertReport(database, {
    villageId: report.villageId,
    timestamp: report.timestamp,
    type: 'scheduledConstructionCancellation',
    outcome: 'scheduledConstructionCancelled',
    tags: [],
  });

  if (reportId === undefined) {
    return undefined;
  }

  database.exec({
    sql: `
      INSERT INTO scheduled_construction_cancellation_reports (
        report_id,
        village_id,
        building_id,
        field_id,
        level,
        reason,
        reason_detail_json
      )
      SELECT
        $report_id,
        $village_id,
        id,
        $field_id,
        $level,
        $reason,
        $reason_detail_json
      FROM building_ids
      WHERE building = $building_id;
    `,
    bind: {
      $report_id: reportId,
      $village_id: report.villageId,
      $building_id: report.buildingId,
      $field_id: report.buildingFieldId,
      $level: report.level,
      $reason: report.reason,
      $reason_detail_json: JSON.stringify(report.reasonDetail),
    },
  });

  return reportId;
};

export const insertMovementReport = (
  database: DbFacade,
  {
    villageId,
    resolvesAt,
    originTileId,
    targetTileId,
    movementType,
    troops,
  }: Pick<
    GameEvent<'troopMovementRelocation'>,
    'villageId' | 'resolvesAt' | 'originTileId' | 'targetTileId' | 'troops'
  > & { movementType: 'reinforcement' | 'relocation' },
) => {
  const resolvedOriginTileId =
    originTileId ??
    database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
      bind: { $village_id: villageId },
      schema: villageSchema.shape.tileId,
    })!;

  const reportId = insertReport(database, {
    villageId,
    timestamp: resolvesAt,
    type: 'movement',
    outcome: 'troopMovement',
    tags: [],
  });

  if (reportId === undefined) {
    return undefined;
  }

  const movementReportId = database.selectValue({
    sql: `
      INSERT INTO movement_reports (
        report_id,
        origin_tile_id,
        target_tile_id,
        movement_type
      )
      VALUES (
        $report_id,
        $origin_tile_id,
        $target_tile_id,
        $movement_type
      )
      RETURNING id;
    `,
    bind: {
      $report_id: reportId,
      $origin_tile_id: resolvedOriginTileId,
      $target_tile_id: targetTileId,
      $movement_type: movementType,
    },
    schema: movementReportSchema.shape.movement.shape.id,
  })!;

  database.exec({
    sql: `
      INSERT INTO movement_report_units (movement_report_id, unit_id, amount)
      SELECT
        $movement_report_id,
        unit_ids.id,
        troop.value
      FROM
        JSON_EACH($troops) AS troop
        JOIN unit_ids
          ON unit_ids.unit = troop.key;
    `,
    bind: {
      $movement_report_id: movementReportId,
      $troops: JSON.stringify(troops),
    },
  });

  return reportId;
};

const battleRecipientSchema = createNewBattleReportSchema.pick({
  villageId: true,
  outcome: true,
});

export const insertBattleReports = (
  database: DbFacade,
  input: CreateNewBattleReport,
  defender?: z.infer<typeof battleRecipientSchema>,
): number[] => {
  const report = createNewBattleReportSchema.parse(input);

  if (report.conquest !== null) {
    const target = database.selectValue({
      sql: `
        SELECT
          CASE WHEN tt.type = 'oasis' THEN 'oasis' ELSE 'village' END
        FROM
          tiles t
          JOIN tile_type_ids tt ON tt.id = t.type_id
        WHERE
          t.id = $tile_id;
      `,
      bind: { $tile_id: report.targetTileId },
      schema: conquestTargetSchema,
    });

    if (target !== report.conquest.target) {
      throw new Error('Conquest target must match the target tile type');
    }
  }

  const recipient = defender && battleRecipientSchema.parse(defender);

  const reportIds = database.selectValues({
    sql: recipient ? insertBattleReportRecipientsQuery : insertReportQuery,
    bind: {
      $village_id: report.villageId,
      $outcome: report.outcome,
      ...(recipient && {
        $defender_village_id: recipient.villageId,
        $defender_outcome: recipient.outcome,
      }),
      $timestamp: report.timestamp,
      $type: 'battle',
    },
    schema: baseReportSchema.shape.id,
  });

  if (reportIds.length === 0) {
    return [];
  }

  const battleReportIds = database.selectValues({
    sql: `
      INSERT INTO battle_reports (
        report_id,
        origin_tile_id,
        target_tile_id,
        is_raid,
        loot_wood,
        loot_clay,
        loot_iron,
        loot_wheat,
        attacker_points,
        defender_points,
        village_destroyed
      )
      SELECT
        value,
        $origin_tile_id,
        $target_tile_id,
        $is_raid,
        $loot_wood,
        $loot_clay,
        $loot_iron,
        $loot_wheat,
        $attacker_points,
        $defender_points,
        $village_destroyed
      FROM json_each($report_ids)
      RETURNING id;
    `,
    bind: {
      $report_ids: JSON.stringify(reportIds),
      $origin_tile_id: report.originTileId,
      $target_tile_id: report.targetTileId,
      $is_raid: report.isRaid ? 1 : 0,
      $loot_wood: report.loot[0],
      $loot_clay: report.loot[1],
      $loot_iron: report.loot[2],
      $loot_wheat: report.loot[3],
      $attacker_points: report.attackerPoints,
      $defender_points: report.defenderPoints,
      $village_destroyed: Number(report.villageDestroyed),
    },
    schema: reportRowIdSchema,
  });

  const battleIds = JSON.stringify(battleReportIds);

  if (report.conquest !== null) {
    database.exec({
      sql: `
        INSERT INTO battle_report_conquests (
          battle_id,
          target,
          loyalty_before,
          loyalty_after,
          succeeded,
          village_conquest_failure_reason_id,
          oasis_capture_failure_reason_id
        )
        SELECT
          value,
          $target,
          $loyalty_before,
          $loyalty_after,
          $succeeded,
          (
            SELECT id
            FROM village_conquest_failure_reason_ids
            WHERE reason = $village_failure_reason
          ),
          (
            SELECT id
            FROM oasis_capture_failure_reason_ids
            WHERE reason = $oasis_failure_reason
          )
        FROM json_each($battle_ids);
      `,
      bind: {
        $battle_ids: battleIds,
        $target: report.conquest.target,
        $loyalty_before: report.loyaltyBefore,
        $loyalty_after: report.loyaltyAfter,
        $succeeded: Number(report.conquest.succeeded),
        $village_failure_reason:
          report.conquest.target === 'village'
            ? report.conquest.failureReason
            : null,
        $oasis_failure_reason:
          report.conquest.target === 'oasis'
            ? report.conquest.failureReason
            : null,
      },
    });
  }

  if (report.trapsDestroyed > 0 || report.rescuedUnits.length > 0) {
    database.exec({
      sql: `
        INSERT INTO battle_report_rescues (battle_id, traps_destroyed)
        SELECT value, $traps_destroyed FROM json_each($battle_ids);
      `,
      bind: {
        $battle_ids: battleIds,
        $traps_destroyed: report.trapsDestroyed,
      },
    });
  }

  const participants = [
    report.attacker,
    report.defender,
    ...report.reinforcements,
  ];

  const inserted = database.selectObjects({
    sql: `
      INSERT INTO battle_report_participants (battle_id, player_id, tile_id)
      SELECT
        battle.value,
        json_extract(participant.value, '$[0]'),
        json_extract(participant.value, '$[1]')
      FROM json_each($battle_ids) AS battle CROSS JOIN jsonb_each($participants) AS participant
      RETURNING id, tile_id;
    `,
    bind: {
      $battle_ids: battleIds,
      $participants: JSON.stringify(
        participants.map(({ playerId, tileId }) => [playerId, tileId]),
      ),
    },
    schema: battleReportParticipantIdSchema,
  });

  // SQLite does not guarantee RETURNING order.
  const participantsByTile = new Map(
    participants.map((participant) => [participant.tileId, participant]),
  );

  const unitRows = inserted.flatMap(({ tile_id, id }) =>
    participantsByTile
      .get(tile_id)!
      .units.map((unit) => ({ ...unit, battleParticipantId: id })),
  );

  if (unitRows.length > 0) {
    database.exec({
      sql: `
        INSERT INTO battle_report_units (
          battle_participant_id,
          unit_id,
          amount_before,
          amount_after,
          amount_hospitalized,
          amount_imprisoned,
          amount_bandaged,
          amount_consumed
        )
        SELECT
          JSON_EXTRACT(unit.value, '$.battleParticipantId'),
          unit_ids.id,
          SUM(JSON_EXTRACT(unit.value, '$.amountBefore')),
          SUM(JSON_EXTRACT(unit.value, '$.amountAfter')),
          SUM(JSON_EXTRACT(unit.value, '$.amountHospitalized')),
          SUM(JSON_EXTRACT(unit.value, '$.amountImprisoned')),
          SUM(JSON_EXTRACT(unit.value, '$.amountBandaged')),
          SUM(JSON_EXTRACT(unit.value, '$.amountConsumed'))
        FROM
          jsonb_each($units) AS unit
          JOIN unit_ids
            ON unit_ids.unit = JSON_EXTRACT(unit.value, '$.unitId')
        GROUP BY
          JSON_EXTRACT(unit.value, '$.battleParticipantId'),
          unit_ids.id;
      `,
      bind: {
        $units: JSON.stringify(unitRows),
      },
    });
  }

  if (report.siegeResults.length > 0) {
    database.exec({
      sql: `
        INSERT INTO battle_report_buildings (
          battle_id,
          building_id,
          field_id,
          requested_building_id,
          targeting,
          outcome,
          reason,
          level_before,
          level_after
        )
        SELECT
          battle.value,
          building_ids.id,
          JSON_EXTRACT(building.value, '$.fieldId'),
          requested.id,
          JSON_EXTRACT(building.value, '$.targeting'),
          JSON_EXTRACT(building.value, '$.outcome'),
          JSON_EXTRACT(building.value, '$.reason'),
          JSON_EXTRACT(building.value, '$.levelBefore'),
          JSON_EXTRACT(building.value, '$.levelAfter')
        FROM
          json_each($battle_ids) AS battle CROSS JOIN JSON_EACH($siege_results) AS building
          LEFT JOIN building_ids
            ON building_ids.building = JSON_EXTRACT(
              building.value,
              '$.buildingId'
            )
          LEFT JOIN building_ids requested
            ON requested.building = JSON_EXTRACT(
              building.value,
              '$.requestedBuildingId'
            )
        ORDER BY CAST(building.key AS INTEGER);
      `,
      bind: {
        $battle_ids: battleIds,
        $siege_results: JSON.stringify(report.siegeResults),
      },
    });
  }

  const heroes = inserted.flatMap(({ tile_id, id }) => {
    const { hero } = participantsByTile.get(tile_id)!;
    return hero ? [{ battleParticipantId: id, ...hero }] : [];
  });

  if (heroes.length > 0) {
    const heroesJson = JSON.stringify(heroes);

    database.exec({
      sql: `
        INSERT INTO battle_report_heroes (
          battle_participant_id,
          hero_id,
          health_before,
          health_after,
          experience_gained
        )
        SELECT
          json_extract(hero.value, '$.battleParticipantId'),
          json_extract(hero.value, '$.heroId'),
          json_extract(hero.value, '$.healthBefore'),
          json_extract(hero.value, '$.healthAfter'),
          json_extract(hero.value, '$.experienceGained')
        FROM
          json_each($heroes) AS hero;
      `,
      bind: { $heroes: heroesJson },
    });

    if (heroes.some(({ consumables }) => consumables.length > 0)) {
      database.exec({
        sql: `
        INSERT INTO battle_report_consumables (battle_participant_id, item_id, amount)
        SELECT
          json_extract(hero.value, '$.battleParticipantId'),
          json_extract(item.value, '$.itemId'),
          SUM(json_extract(item.value, '$.amount'))
        FROM
          json_each($heroes) AS hero,
          json_each(hero.value, '$.consumables') AS item
        GROUP BY
          json_extract(hero.value, '$.battleParticipantId'),
          json_extract(item.value, '$.itemId');
      `,
        bind: { $heroes: heroesJson },
      });
    }
  }

  if (report.rescuedUnits.length > 0) {
    database.exec({
      sql: `
        INSERT INTO battle_report_rescued_units (
          battle_id,
          player_id,
          home_tile_id,
          unit_id,
          amount_freed,
          amount_died
        )
        SELECT
          battle.value,
          json_extract(unit.value, '$.playerId'),
          json_extract(unit.value, '$.homeTileId'),
          ui.id,
          SUM(json_extract(unit.value, '$.amountFreed')),
          SUM(json_extract(unit.value, '$.amountDied'))
        FROM
          json_each($battle_ids) AS battle CROSS JOIN json_each($units) AS unit
          JOIN unit_ids ui ON ui.unit = json_extract(unit.value, '$.unitId')
        GROUP BY
          battle.value,
          json_extract(unit.value, '$.playerId'),
          json_extract(unit.value, '$.homeTileId'),
          ui.id;
      `,
      bind: {
        $battle_ids: battleIds,
        $units: JSON.stringify(report.rescuedUnits),
      },
    });
  }

  if (report.capturedAnimals.length > 0) {
    database.exec({
      sql: `
        INSERT INTO battle_report_captured_animals (battle_id, unit_id, amount)
        SELECT
          battle.value,
          ui.id,
          SUM(json_extract(unit.value, '$.amount'))
        FROM
          json_each($battle_ids) AS battle CROSS JOIN json_each($units) AS unit
          JOIN unit_ids ui ON ui.unit = json_extract(unit.value, '$.unitId')
        GROUP BY
          battle.value,
          ui.id;
      `,
      bind: {
        $battle_ids: battleIds,
        $units: JSON.stringify(report.capturedAnimals),
      },
    });
  }

  if (report.stolenItems.length > 0) {
    database.exec({
      sql: `
        INSERT INTO battle_report_stolen_items (battle_id, item_id, amount)
        SELECT
          battle.value,
          json_extract(item.value, '$.itemId'),
          SUM(json_extract(item.value, '$.amount'))
        FROM
          json_each($battle_ids) AS battle CROSS JOIN json_each($items) AS item
        GROUP BY
          battle.value,
          json_extract(item.value, '$.itemId');
      `,
      bind: {
        $battle_ids: battleIds,
        $items: JSON.stringify(report.stolenItems),
      },
    });
  }

  return reportIds;
};

export const insertBattleReport = (
  database: DbFacade,
  input: CreateNewBattleReport,
) => {
  return insertBattleReports(database, input)[0];
};

export const insertTradeReport = (
  database: DbFacade,
  report: CreateNewTradeReport,
): number | undefined => {
  const reportId = database.selectValue({
    sql: insertTradeReportQuery,
    bind: {
      $village_id: report.villageId,
      $timestamp: report.timestamp,
      $type: 'trade',
      $outcome: report.outcome,
      $origin_tile_id: report.originTileId,
      $target_tile_id: report.targetTileId,
    },
    schema: baseReportSchema.shape.id,
  });

  if (reportId === undefined) {
    return undefined;
  }

  database.exec({
    sql: `
      INSERT INTO trade_reports (
        report_id,
        origin_tile_id,
        target_tile_id,
        wood,
        clay,
        iron,
        wheat
      )
      VALUES (
        $report_id,
        $origin_tile_id,
        $target_tile_id,
        $wood,
        $clay,
        $iron,
        $wheat
      );
    `,
    bind: {
      $report_id: reportId,
      $origin_tile_id: report.originTileId,
      $target_tile_id: report.targetTileId,
      $wood: report.resources.wood,
      $clay: report.resources.clay,
      $iron: report.resources.iron,
      $wheat: report.resources.wheat,
    },
  });

  return reportId;
};

export const insertScoutingReport = (
  database: DbFacade,
  report: CreateNewScoutingReport,
): number | undefined => {
  const reportId = insertReport(database, {
    villageId: report.villageId,
    timestamp: report.timestamp,
    type: 'scouting',
    outcome: report.outcome,
    tags: [],
  });

  if (reportId === undefined) {
    return undefined;
  }

  const scoutingReportId = database.selectValue({
    sql: `
      INSERT INTO scouting_reports (
        report_id,
        origin_tile_id,
        target_tile_id,
        target_player_id,
        perspective,
        successful,
        scouting_target,
        wood,
        clay,
        iron,
        wheat,
        item_id,
        item_amount
      )
      VALUES (
        $report_id,
        $origin_tile_id,
        $target_tile_id,
        $target_player_id,
        $perspective,
        $successful,
        $target,
        $wood,
        $clay,
        $iron,
        $wheat,
        $item_id,
        $item_amount
      )
      RETURNING id;
    `,
    bind: {
      $report_id: reportId,
      $origin_tile_id: report.originTileId,
      $target_tile_id: report.targetTileId,
      $target_player_id: report.targetPlayerId,
      $perspective: report.perspective,
      $successful: report.successful ? 1 : 0,
      $target: report.target,
      $wood: report.resources?.wood ?? null,
      $clay: report.resources?.clay ?? null,
      $iron: report.resources?.iron ?? null,
      $wheat: report.resources?.wheat ?? null,
      $item_id: report.itemId ?? null,
      $item_amount: report.itemAmount ?? null,
    },
    schema: scoutingReportSchema.shape.scouting.shape.id,
  })!;

  database.exec({
    sql: `
      INSERT INTO scouting_report_attacker_units (
        scouting_report_id,
        unit_id,
        amount_before,
        amount_after
      )
      SELECT
        $scouting_report_id,
        unit_ids.id,
        JSON_EXTRACT(unit.value, '$.amountBefore'),
        JSON_EXTRACT(unit.value, '$.amountAfter')
      FROM
        JSON_EACH($units) AS unit
        JOIN unit_ids
          ON unit_ids.unit = JSON_EXTRACT(unit.value, '$.unitId');
    `,
    bind: {
      $scouting_report_id: scoutingReportId,
      $units: JSON.stringify(report.attacker.units),
    },
  });

  const defenderUnits = report.defender.units.map((unit) => ({
    ...unit,
    role: 'defender',
    tileId: report.targetTileId,
  }));

  const reinforcementUnits = (report.defender.reinforcements ?? []).flatMap(
    (reinforcement) =>
      reinforcement.units.map((unit) => ({
        ...unit,
        role: 'reinforcement',
        tileId: reinforcement.tileId,
      })),
  );

  database.exec({
    sql: `
      INSERT INTO scouting_report_units (
        scouting_report_id,
        role,
        tile_id,
        unit_id,
        amount
      )
      SELECT
        $scouting_report_id,
        JSON_EXTRACT(unit.value, '$.role'),
        JSON_EXTRACT(unit.value, '$.tileId'),
        unit_ids.id,
        JSON_EXTRACT(unit.value, '$.amount')
      FROM
        jsonb_each($units) AS unit
        JOIN unit_ids
          ON unit_ids.unit = JSON_EXTRACT(unit.value, '$.unitId');
    `,
    bind: {
      $scouting_report_id: scoutingReportId,
      $units: JSON.stringify([...defenderUnits, ...reinforcementUnits]),
    },
  });

  database.exec({
    sql: `
      INSERT INTO scouting_report_structures (scouting_report_id, building_id, level)
      SELECT
        $scouting_report_id,
        building_ids.id,
        JSON_EXTRACT(structure.value, '$.level')
      FROM
        JSON_EACH($structures) AS structure
        JOIN building_ids
          ON building_ids.building = JSON_EXTRACT(structure.value, '$.buildingId');
    `,
    bind: {
      $scouting_report_id: scoutingReportId,
      $structures: JSON.stringify(report.defensiveStructures ?? []),
    },
  });

  return reportId;
};
