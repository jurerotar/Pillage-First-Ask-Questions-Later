import type { z } from 'zod';
import { unitsMap } from '@pillage-first/game-assets/units';
import { getUnitsByTribeWithHero } from '@pillage-first/game-assets/utils/units';
import {
  type ReportDto,
  reportDtoSchema,
  reportListingDtoSchema,
} from '@pillage-first/types/dtos/report';
import type {
  BattleSiegeResult,
  BattleType,
} from '@pillage-first/types/models/battle';
import {
  battleConquestSchema,
  battleSchema,
  battleUnitSchema,
} from '@pillage-first/types/models/battle';
import {
  type BattleReportSummary,
  baseReportSchema,
  type movementReportUnitSchema,
} from '@pillage-first/types/models/report';
import {
  type CombatUnit,
  calculateCombatStatistics,
  calculateSurvivingCarryCapacity,
  canAttackerSeeDefendingTroops,
} from '@pillage-first/utils/game/combat';
import type {
  getReportListingsRowSchema,
  getReportsRowSchema,
} from '../schemas/report-schemas';

type ReportRow = z.infer<typeof getReportsRowSchema>;
type ReportListingRow = z.infer<typeof getReportListingsRowSchema>;
type ReportListingDto = z.infer<typeof reportListingDtoSchema>;
type BattleReportRow = Extract<ReportRow, { type: 'battle' }>;
type AdventureReportRow = Extract<ReportRow, { type: 'adventure' }>;
type MovementReportRow = Extract<ReportRow, { type: 'movement' }>;
type TradeReportRow = Extract<ReportRow, { type: 'trade' }>;
type HuntingPartyReportRow = Extract<ReportRow, { type: 'huntingParty' }>;
type GatheringExpeditionReportRow = Extract<
  ReportRow,
  { type: 'gatheringExpedition' }
>;
type ScoutingReportRow = Extract<ReportRow, { type: 'scouting' }>;
type UnitResearchReportRow = Extract<ReportRow, { type: 'unitResearch' }>;
type UnitImprovementReportRow = Extract<ReportRow, { type: 'unitImprovement' }>;
type VillageFoundedReportRow = Extract<ReportRow, { type: 'villageFounded' }>;
type ScheduledConstructionCancellationReportRow = Extract<
  ReportRow,
  { type: 'scheduledConstructionCancellation' }
>;

const mapBattleReportRowToSummaryDto = (
  row: BattleReportRow,
): BattleReportSummary => {
  return {
    originName: row.battle_origin_name,
    originCoordinates: { x: row.battle_origin_x, y: row.battle_origin_y },
    targetName: row.battle_target_name,
    targetCoordinates: { x: row.battle_target_x, y: row.battle_target_y },
    movementType: row.battle_is_raid ? 'raid' : 'attack',
  };
};

const mapAdventureReportRowToSummaryDto = (row: AdventureReportRow) => {
  return {
    originPlayerName: row.adventure_origin_player_name,
    originPlayerSlug: row.adventure_origin_player_slug,
    originVillageName: row.adventure_origin_village_name,
    originCoordinates: {
      x: row.adventure_origin_x,
      y: row.adventure_origin_y,
    },
    tribe: row.adventure_origin_tribe,
  };
};

const mapMovementReportRowToSummaryDto = (row: MovementReportRow) => {
  return {
    originPlayerName: row.movement_origin_player_name,
    originPlayerSlug: row.movement_origin_player_slug,
    originName: row.movement_origin_name,
    originCoordinates: {
      x: row.movement_origin_x,
      y: row.movement_origin_y,
    },
    targetPlayerName: row.movement_target_player_name,
    targetPlayerSlug: row.movement_target_player_slug,
    targetName: row.movement_target_name,
    targetCoordinates: {
      x: row.movement_target_x,
      y: row.movement_target_y,
    },
    movementType: row.movement_type,
  };
};

const mapTradeReportRowToSummaryDto = (row: TradeReportRow) => {
  return {
    originPlayerName: row.trade_origin_player_name,
    originPlayerSlug: row.trade_origin_player_slug,
    originName: row.trade_origin_name,
    originCoordinates: { x: row.trade_origin_x, y: row.trade_origin_y },
    targetPlayerName: row.trade_target_player_name,
    targetPlayerSlug: row.trade_target_player_slug,
    targetName: row.trade_target_name,
    targetCoordinates: { x: row.trade_target_x, y: row.trade_target_y },
  };
};

const mapReportStateToDto = (tagsJson: string) => {
  const tags = baseReportSchema.shape.tags.parse(JSON.parse(tagsJson));

  return {
    isRead: tags.includes('read'),
    isArchived: tags.includes('archived'),
  };
};

const mapBaseReportRowToDto = (row: ReportRow | ReportListingRow) => ({
  id: row.id,
  villageId: row.village_id,
  timestamp: row.timestamp,
  outcome: row.outcome,
  ...mapReportStateToDto(row.tags_json),
});

export const mapReportListingRowToDto = (
  row: ReportListingRow,
): ReportListingDto => {
  const summary = JSON.parse(row.summary_json);
  const base = mapBaseReportRowToDto(row);

  if (row.type === 'unitResearch') {
    return reportListingDtoSchema.parse({
      ...base,
      type: row.type,
      summary: {
        villageId: summary.villageId,
        villageName: summary.villageName,
        villageCoordinates: summary.villageCoordinates,
      },
      unitId: summary.unitId,
    });
  }

  if (row.type === 'unitImprovement') {
    return reportListingDtoSchema.parse({
      ...base,
      type: row.type,
      summary: {
        villageId: summary.villageId,
        villageName: summary.villageName,
        villageCoordinates: summary.villageCoordinates,
      },
      unitId: summary.unitId,
      level: summary.level,
    });
  }

  if (row.type === 'scheduledConstructionCancellation') {
    return reportListingDtoSchema.parse({
      ...base,
      type: row.type,
      summary: {
        villageId: summary.villageId,
        villageName: summary.villageName,
        villageCoordinates: summary.villageCoordinates,
      },
      buildingId: summary.buildingId,
      buildingFieldId: summary.buildingFieldId,
      level: summary.level,
      reason: summary.reason,
      reasonDetail: summary.reasonDetail,
    });
  }

  return reportListingDtoSchema.parse({
    ...base,
    type: row.type,
    summary,
  });
};

export const mapBattleReportRowToDto = (
  rows: BattleReportRow[],
  siegeResults: BattleSiegeResult[],
) => {
  const [row] = rows;

  const participants = new Map<number, BattleType['attacker']>();
  const reinforcements: BattleType['defender']['reinforcements'] = [];
  const attackerUnits: CombatUnit[] = [];
  const defenderUnits: CombatUnit[] = [];
  let attacker: BattleType['attacker'] | undefined;
  let defender: BattleType['attacker'] | undefined;

  for (const participantRow of rows) {
    let participant = participants.get(participantRow.participant_id);
    if (!participant) {
      participant = {
        player: {
          id: participantRow.participant_player_id,
          name: participantRow.participant_player_name,
          slug: participantRow.participant_player_slug ?? undefined,
        },
        village: {
          id: participantRow.participant_village_id,
          tileId: participantRow.participant_tile_id,
          name: participantRow.participant_location_name,
          coordinates: {
            x: participantRow.participant_x,
            y: participantRow.participant_y,
          },
        },
        troops: {
          id: participantRow.participant_id,
          tribe: participantRow.participant_tribe,
          units: [],
          hero:
            participantRow.hero_json === null
              ? null
              : JSON.parse(participantRow.hero_json),
        },
      };
      participants.set(participantRow.participant_id, participant);

      if (participantRow.participant_role === 'attacker') {
        attacker = participant;
      } else if (participantRow.participant_is_reinforcement) {
        reinforcements.push(participant);
      } else {
        defender = participant;
      }
    }

    if (participantRow.participant_unit_id !== null) {
      const battleUnit = battleUnitSchema.parse({
        unitId: participantRow.participant_unit_id,
        amountBefore: participantRow.participant_amount_before,
        amountAfter: participantRow.participant_amount_after,
        amountHospitalized: participantRow.participant_amount_hospitalized,
        amountImprisoned: participantRow.participant_amount_imprisoned,
        amountBandaged: participantRow.participant_amount_bandaged,
        amountConsumed: participantRow.participant_amount_consumed,
      });
      participant.troops.units.push(battleUnit);

      const unit = unitsMap.get(participantRow.participant_unit_id);
      if (unit) {
        const combatUnits =
          participantRow.participant_role === 'attacker'
            ? attackerUnits
            : defenderUnits;

        combatUnits.push({
          ...battleUnit,
          unitWheatConsumption: unit.unitWheatConsumption,
          baseRecruitmentCost: unit.baseRecruitmentCost,
          unitCarryCapacity: unit.unitCarryCapacity,
        });
      }
    }
  }

  if (!attacker || !defender) {
    throw new Error(`Battle participants missing for report ${row.id}`);
  }

  const battle = battleSchema.parse({
    id: row.battle_id,
    attacker,
    defender: { ...defender, reinforcements },
    outcome: {
      loot: [row.loot_wood, row.loot_clay, row.loot_iron, row.loot_wheat],
      totalCarryCapacity: calculateSurvivingCarryCapacity(attackerUnits),
      loyaltyBefore: row.loyalty_before,
      loyaltyAfter: row.loyalty_after,
      conquest:
        row.conquest_target === null
          ? null
          : battleConquestSchema.parse({
              target: row.conquest_target,
              succeeded: Boolean(row.conquest_succeeded),
              failureReason: row.conquest_failure_reason,
            }),
      villageDestroyed: Boolean(row.village_destroyed),
      trapsDestroyed: row.traps_destroyed,
      rescuedUnits: JSON.parse(row.rescued_units_json),
      capturedAnimals: JSON.parse(row.captured_animals_json),
      stolenItems: JSON.parse(row.stolen_items_json),
    },
    siegeResults,
    statistics: {
      attacker: {
        ...calculateCombatStatistics(attackerUnits),
        points: row.attacker_points,
      },
      defender: {
        ...calculateCombatStatistics(defenderUnits),
        points: row.defender_points,
      },
    },
  });

  const ownsParticipant = (participant: BattleType['attacker']) =>
    participant.village.id === row.village_id;

  const canSeeDefenders =
    ownsParticipant(battle.defender) ||
    (ownsParticipant(battle.attacker) &&
      canAttackerSeeDefendingTroops(
        battle.attacker.troops.units,
        [battle.defender, ...battle.defender.reinforcements].flatMap(
          ({ troops }) => troops.units,
        ),
      ));

  const redactParticipant = (
    participant: BattleType['attacker'],
    role: 'attacker' | 'defender' | 'reinforcement',
  ) => {
    if (ownsParticipant(participant)) {
      return participant;
    }

    const { troops } = participant;

    const showHospitalized =
      role === 'reinforcement' &&
      ownsParticipant(battle.defender) &&
      participant.player.id !== null &&
      participant.player.id === battle.defender.player.id;

    const units =
      role === 'attacker' || canSeeDefenders
        ? troops.units.map((unit) => ({
            ...unit,
            amountHospitalized: showHospitalized
              ? unit.amountHospitalized
              : null,
            amountBandaged: null,
          }))
        : getUnitsByTribeWithHero(troops.tribe).map(({ id }) => ({
            unitId: id,
            amountBefore: null,
            amountAfter: null,
            amountHospitalized: null,
            amountImprisoned: null,
            amountBandaged: null,
            amountConsumed: null,
          }));

    return {
      ...participant,
      troops: { ...troops, units, hero: null },
    };
  };

  return reportDtoSchema.parse({
    ...mapBaseReportRowToDto(row),
    type: 'battle',
    summary: mapBattleReportRowToSummaryDto(row),
    battle: {
      ...battle,
      attacker: redactParticipant(battle.attacker, 'attacker'),
      defender: {
        ...redactParticipant(battle.defender, 'defender'),
        reinforcements: battle.defender.reinforcements
          .filter(
            (participant) => canSeeDefenders || ownsParticipant(participant),
          )
          .map((participant) =>
            redactParticipant(participant, 'reinforcement'),
          ),
      },
      outcome: canSeeDefenders
        ? battle.outcome
        : {
            ...battle.outcome,
            loyaltyBefore: null,
            loyaltyAfter: null,
            conquest: null,
            villageDestroyed: null,
            trapsDestroyed: null,
            rescuedUnits: null,
            capturedAnimals: null,
            stolenItems: null,
          },
      siegeResults: canSeeDefenders ? battle.siegeResults : null,
      statistics: {
        attacker: battle.statistics.attacker,
        defender: canSeeDefenders ? battle.statistics.defender : null,
      },
    },
  });
};

export const mapAdventureReportRowToDto = (
  row: AdventureReportRow,
): ReportDto => ({
  ...mapBaseReportRowToDto(row),
  type: 'adventure',
  summary: mapAdventureReportRowToSummaryDto(row),
  adventureId: row.adventure_id,
  itemId: row.item_id,
  itemAmount: row.item_amount,
  healthBefore: row.health_before,
  healthAfter: row.health_after,
});

export const mapMovementReportRowToDto = (
  row: MovementReportRow,
  movementUnits: z.infer<typeof movementReportUnitSchema>[],
): ReportDto => ({
  ...mapBaseReportRowToDto(row),
  type: 'movement',
  summary: mapMovementReportRowToSummaryDto(row),
  movement: {
    id: row.movement_id,
    tribe: row.movement_tribe,
    originTileId: row.movement_origin_tile_id,
    targetTileId: row.movement_target_tile_id,
    movementType: row.movement_type,
    units: movementUnits,
  },
});

export const mapTradeReportRowToDto = (row: TradeReportRow): ReportDto => ({
  ...mapBaseReportRowToDto(row),
  type: 'trade',
  summary: mapTradeReportRowToSummaryDto(row),
  trade: {
    id: row.trade_id,
    originTileId: row.trade_origin_tile_id,
    targetTileId: row.trade_target_tile_id,
    resources: [
      row.trade_wood,
      row.trade_clay,
      row.trade_iron,
      row.trade_wheat,
    ],
  },
});

const mapExpeditionReportRowToSummaryDto = (
  row: HuntingPartyReportRow | GatheringExpeditionReportRow,
) => ({
  villageName: row.expedition_village_name,
  villageCoordinates: {
    x: row.expedition_village_x,
    y: row.expedition_village_y,
  },
});

export const mapHuntingPartyReportRowToDto = (
  row: HuntingPartyReportRow,
  units: z.infer<typeof movementReportUnitSchema>[],
) =>
  reportDtoSchema.parse({
    ...mapBaseReportRowToDto(row),
    type: 'huntingParty',
    summary: mapExpeditionReportRowToSummaryDto(row),
    tribe: row.expedition_tribe,
    units,
  });

export const mapGatheringExpeditionReportRowToDto = (
  row: GatheringExpeditionReportRow,
  units: z.infer<typeof movementReportUnitSchema>[],
) =>
  reportDtoSchema.parse({
    ...mapBaseReportRowToDto(row),
    type: 'gatheringExpedition',
    summary: mapExpeditionReportRowToSummaryDto(row),
    tribe: row.expedition_tribe,
    units,
    loot: [row.loot_wood, row.loot_clay, row.loot_iron, row.loot_wheat],
  });

export const mapScoutingReportRowToDto = (
  row: ScoutingReportRow,
  attackerUnits: {
    unitId: string;
    amountBefore: number;
    amountAfter: number;
  }[],
  units: {
    role: 'defender' | 'reinforcement';
    tileId: number;
    unitId: string;
    amount: number;
    tribe: ScoutingReportRow['attacker_tribe'];
    playerName: string;
    playerSlug: string;
    villageName: string;
    x: number;
    y: number;
  }[],
  defensiveStructures: { buildingId: string; level: number }[],
) => {
  const hideIntelligence = !row.successful;

  const defenderUnits: Pick<(typeof units)[number], 'unitId' | 'amount'>[] = [];

  if (!hideIntelligence) {
    for (const { role, unitId, amount } of units) {
      if (role === 'defender') {
        defenderUnits.push({ unitId, amount });
      }
    }
  }

  const reinforcementRows = units.filter(
    ({ role }) => role === 'reinforcement',
  );
  const reinforcements = [
    ...new Set(reinforcementRows.map(({ tileId }) => tileId)),
  ].map((tileId) => {
    const rows = reinforcementRows.filter((unit) => unit.tileId === tileId);
    const [first] = rows;
    return {
      tribe: first.tribe,
      player: { name: first.playerName, slug: first.playerSlug },
      village: {
        name: first.villageName,
        coordinates: { x: first.x, y: first.y },
      },
      units: rows.map(({ unitId, amount }) => ({ unitId, amount })),
    };
  });

  return reportDtoSchema.parse({
    ...mapBaseReportRowToDto(row),
    type: 'scouting',
    summary: {
      originPlayerName: row.origin_player_name,
      originPlayerSlug: row.origin_player_slug,
      originName: row.origin_name,
      originCoordinates: { x: row.origin_x, y: row.origin_y },
      targetPlayerName: row.target_player_name,
      targetPlayerSlug: row.target_player_slug,
      targetName: row.target_name,
      targetCoordinates: { x: row.target_x, y: row.target_y },
    },
    scouting: {
      id: row.scouting_id,
      perspective: row.perspective,
      successful: Boolean(row.successful),
      target: row.scouting_target,
      attacker: {
        tribe: row.attacker_tribe,
        units: attackerUnits,
      },
      defender: {
        tribe: row.defender_tribe,
        units: defenderUnits,
        reinforcements: hideIntelligence ? [] : reinforcements,
      },
      resources:
        hideIntelligence || row.wood === null
          ? null
          : [row.wood, row.clay, row.iron, row.wheat],
      itemId: hideIntelligence ? null : row.item_id,
      itemAmount: hideIntelligence ? null : row.item_amount,
      defensiveStructures: hideIntelligence ? [] : defensiveStructures,
    },
  });
};

export const mapUnitResearchReportRowToDto = (
  row: UnitResearchReportRow,
): ReportDto => ({
  ...mapBaseReportRowToDto(row),
  type: 'unitResearch',
  summary: {
    villageId: row.village_id,
    villageName: row.village_name,
    villageCoordinates: { x: row.village_x, y: row.village_y },
  },
  unitId: row.unit_id,
});

export const mapUnitImprovementReportRowToDto = (
  row: UnitImprovementReportRow,
): ReportDto => ({
  ...mapBaseReportRowToDto(row),
  type: 'unitImprovement',
  summary: {
    villageId: row.village_id,
    villageName: row.village_name,
    villageCoordinates: { x: row.village_x, y: row.village_y },
  },
  unitId: row.unit_id,
  level: row.level,
});

export const mapVillageFoundedReportRowToDto = (
  row: VillageFoundedReportRow,
): ReportDto => ({
  ...mapBaseReportRowToDto(row),
  type: 'villageFounded',
  summary: {
    originName: row.origin_name,
    originCoordinates: { x: row.origin_x, y: row.origin_y },
    targetName: row.target_name,
    targetCoordinates: { x: row.target_x, y: row.target_y },
  },
  originTileId: row.origin_tile_id,
  targetTileId: row.target_tile_id,
});

export const mapScheduledConstructionCancellationReportRowToDto = (
  row: ScheduledConstructionCancellationReportRow,
): ReportDto => ({
  ...mapBaseReportRowToDto(row),
  type: 'scheduledConstructionCancellation',
  summary: {
    villageId: row.village_id,
    villageName: row.village_name,
    villageCoordinates: { x: row.village_x, y: row.village_y },
  },
  buildingId: row.building_id,
  buildingFieldId: row.field_id,
  level: row.level,
  reason: row.reason,
  reasonDetail: row.reason_detail_json,
});
