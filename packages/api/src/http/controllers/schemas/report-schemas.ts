import { z } from 'zod';
import {
  battleHeroOutcomeSchema,
  battleOutcomeSchema,
  battleSiegeResultSchema,
  battleStatisticsSchema,
  battleUnitSchema,
  oasisCaptureFailureReasonSchema,
  villageConquestFailureReasonSchema,
} from '@pillage-first/types/models/battle';
import { buildingIdSchema } from '@pillage-first/types/models/building';
import { buildingFieldSchema } from '@pillage-first/types/models/building-field';
import { playerSchema } from '@pillage-first/types/models/player';
import {
  adventureReportSchema,
  baseReportSchema,
  battleResultIdSchema,
  movementReportSchema,
  movementReportSummarySchema,
  reportSideSchema,
  scheduledConstructionCancellationReasonSchema,
  scheduledConstructionCancellationReportSchema,
  scoutingReportSchema,
  tradeReportSchema,
} from '@pillage-first/types/models/report';
import {
  resourceBundleSchema,
  resourcesSchema,
} from '@pillage-first/types/models/resource';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { tribeSchema } from '@pillage-first/types/models/tribe';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import {
  integerVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

export const getReportListingsRowSchema = z.strictObject({
  id: baseReportSchema.shape.id,
  village_id: integerVillageIdSchema,
  timestamp: baseReportSchema.shape.timestamp,
  type: baseReportSchema.shape.type,
  outcome: baseReportSchema.shape.outcome,
  summary_json: z.string(),
  tags_json: z.string(),
});

export const getReportTypeRowSchema = z.strictObject({
  type: baseReportSchema.shape.type,
});

export const unreadReportCountSchema = z.int().nonnegative();

const nullableReportDetailColumns = z
  .strictObject({
    battle_is_raid: z.int().nullable(),
    battle_origin_name: villageSchema.shape.name.nullable(),
    battle_origin_x: z.int().nullable(),
    battle_origin_y: z.int().nullable(),
    battle_target_name: villageSchema.shape.name.nullable(),
    battle_target_x: z.int().nullable(),
    battle_target_y: z.int().nullable(),
    adventure_id: z.int().nullable(),
    item_id: z.int().nullable(),
    item_amount: z.int().nullable(),
    health_before: numberSchema.nullable(),
    health_after: numberSchema.nullable(),
    adventure_origin_player_name: playerSchema.shape.name.nullable(),
    adventure_origin_player_slug: playerSchema.shape.slug.nullable(),
    adventure_origin_village_name: villageSchema.shape.name.nullable(),
    adventure_origin_x: z.int().nullable(),
    adventure_origin_y: z.int().nullable(),
    adventure_origin_tribe: tribeSchema.nullable(),
    movement_id: z.int().nullable(),
    movement_type: z.enum(['reinforcement', 'relocation']).nullable(),
    movement_tribe: tribeSchema.nullable(),
    movement_origin_tile_id: tileIdSchema.nullable(),
    movement_target_tile_id: tileIdSchema.nullable(),
    movement_origin_player_name: playerSchema.shape.name.nullable(),
    movement_origin_player_slug: playerSchema.shape.slug.nullable(),
    movement_origin_name: villageSchema.shape.name.nullable(),
    movement_origin_x: z.int().nullable(),
    movement_origin_y: z.int().nullable(),
    movement_target_player_name: playerSchema.shape.name.nullable(),
    movement_target_player_slug: playerSchema.shape.slug.nullable(),
    movement_target_name: villageSchema.shape.name.nullable(),
    movement_target_x: z.int().nullable(),
    movement_target_y: z.int().nullable(),
    trade_id: z.int().nullable(),
    trade_origin_tile_id: tileIdSchema.nullable(),
    trade_target_tile_id: tileIdSchema.nullable(),
    trade_origin_player_name: playerSchema.shape.name.nullable(),
    trade_origin_player_slug: playerSchema.shape.slug.nullable(),
    trade_origin_name: villageSchema.shape.name.nullable(),
    trade_origin_x: z.int().nullable(),
    trade_origin_y: z.int().nullable(),
    trade_target_player_name: playerSchema.shape.name.nullable(),
    trade_target_player_slug: playerSchema.shape.slug.nullable(),
    trade_target_name: villageSchema.shape.name.nullable(),
    trade_target_x: z.int().nullable(),
    trade_target_y: z.int().nullable(),
    trade_wood: resourcesSchema.shape.wood.nullable(),
    trade_clay: resourcesSchema.shape.clay.nullable(),
    trade_iron: resourcesSchema.shape.iron.nullable(),
    trade_wheat: resourcesSchema.shape.wheat.nullable(),
  })
  .partial().shape;

const baseReportRowSchema = z.strictObject({
  id: baseReportSchema.shape.id,
  village_id: integerVillageIdSchema,
  timestamp: baseReportSchema.shape.timestamp,
  outcome: baseReportSchema.shape.outcome,
  tags_json: z.string(),
  ...nullableReportDetailColumns,
});

export const battleReportRowSchema = z.strictObject({
  ...baseReportRowSchema.shape,
  type: z.literal('battle'),
  battle_is_raid: z.union([z.literal(0), z.literal(1)]),
  battle_origin_name: villageSchema.shape.name,
  battle_origin_x: z.int(),
  battle_origin_y: z.int(),
  battle_target_name: villageSchema.shape.name,
  battle_target_x: z.int(),
  battle_target_y: z.int(),
  battle_id: z.int(),
  origin_tile_id: tileIdSchema,
  target_tile_id: tileIdSchema,
  loot_wood: resourcesSchema.shape.wood,
  loot_clay: resourcesSchema.shape.clay,
  loot_iron: resourcesSchema.shape.iron,
  loot_wheat: resourcesSchema.shape.wheat,
  attacker_points: battleStatisticsSchema.shape.points,
  defender_points: battleStatisticsSchema.shape.points,
  loyalty_before: battleOutcomeSchema.shape.loyaltyBefore,
  loyalty_after: battleOutcomeSchema.shape.loyaltyAfter,
  conquest_target: z.enum(['village', 'oasis']).nullable(),
  conquest_succeeded: z.union([z.literal(0), z.literal(1)]).nullable(),
  conquest_failure_reason: z
    .union([
      villageConquestFailureReasonSchema,
      oasisCaptureFailureReasonSchema,
    ])
    .nullable(),
  village_destroyed: z.union([z.literal(0), z.literal(1)]),
  traps_destroyed: battleOutcomeSchema.shape.trapsDestroyed,
  rescued_units_json: z.string(),
  captured_animals_json: z.string(),
  stolen_items_json: z.string(),
  hero_json: z.string().nullable(),
  participant_id: z.int(),
  participant_player_id: z.int().nullable(),
  participant_tile_id: tileIdSchema,
  participant_role: reportSideSchema,
  participant_tribe: tribeSchema,
  participant_is_reinforcement: z.union([z.literal(0), z.literal(1)]),
  participant_player_name: playerSchema.shape.name,
  participant_player_slug: playerSchema.shape.slug.nullable(),
  participant_village_id: integerVillageIdSchema.nullable(),
  participant_location_name: villageSchema.shape.name,
  participant_x: z.int(),
  participant_y: z.int(),
  participant_unit_id: unitIdSchema.nullable(),
  participant_amount_before: battleUnitSchema.shape.amountBefore.nullable(),
  participant_amount_after: battleUnitSchema.shape.amountAfter.nullable(),
  participant_amount_hospitalized:
    battleUnitSchema.shape.amountHospitalized.nullable(),
  participant_amount_imprisoned:
    battleUnitSchema.shape.amountImprisoned.nullable(),
  participant_amount_bandaged: battleUnitSchema.shape.amountBandaged.nullable(),
  participant_amount_consumed: battleUnitSchema.shape.amountConsumed.nullable(),
});

export const battleReportSiegeResultRowSchema = battleSiegeResultSchema;

export const adventureReportRowSchema = z.strictObject({
  ...baseReportRowSchema.shape,
  type: z.literal('adventure'),
  adventure_id: adventureReportSchema.shape.adventureId,
  health_before: adventureReportSchema.shape.healthBefore,
  health_after: adventureReportSchema.shape.healthAfter,
  item_id: adventureReportSchema.shape.itemId,
  item_amount: adventureReportSchema.shape.itemAmount,
  adventure_origin_player_name: playerSchema.shape.name,
  adventure_origin_player_slug: playerSchema.shape.slug,
  adventure_origin_village_name: villageSchema.shape.name,
  adventure_origin_x: z.int(),
  adventure_origin_y: z.int(),
  adventure_origin_tribe: tribeSchema,
});

export const movementReportRowSchema = z.strictObject({
  ...baseReportRowSchema.shape,
  type: z.literal('movement'),
  movement_id: movementReportSchema.shape.movement.shape.id,
  movement_type: movementReportSchema.shape.movement.shape.movementType,
  movement_tribe: tribeSchema,
  movement_origin_tile_id: tileIdSchema,
  movement_target_tile_id: tileIdSchema,
  movement_origin_player_name: playerSchema.shape.name,
  movement_origin_player_slug: playerSchema.shape.slug,
  movement_origin_name: villageSchema.shape.name,
  movement_origin_x: z.int(),
  movement_origin_y: z.int(),
  movement_target_player_name:
    movementReportSummarySchema.shape.targetPlayerName,
  movement_target_player_slug:
    movementReportSummarySchema.shape.targetPlayerSlug,
  movement_target_name: villageSchema.shape.name,
  movement_target_x: z.int(),
  movement_target_y: z.int(),
});

export const tradeReportRowSchema = z.strictObject({
  ...baseReportRowSchema.shape,
  type: z.literal('trade'),
  trade_id: tradeReportSchema.shape.trade.shape.id,
  trade_origin_tile_id: tileIdSchema,
  trade_target_tile_id: tileIdSchema,
  trade_origin_player_name: playerSchema.shape.name,
  trade_origin_player_slug: playerSchema.shape.slug,
  trade_origin_name: villageSchema.shape.name,
  trade_origin_x: z.int(),
  trade_origin_y: z.int(),
  trade_target_player_name: playerSchema.shape.name,
  trade_target_player_slug: playerSchema.shape.slug,
  trade_target_name: villageSchema.shape.name,
  trade_target_x: z.int(),
  trade_target_y: z.int(),
  trade_wood: resourcesSchema.shape.wood,
  trade_clay: resourcesSchema.shape.clay,
  trade_iron: resourcesSchema.shape.iron,
  trade_wheat: resourcesSchema.shape.wheat,
});

const expeditionReportRowSchema = z.strictObject({
  ...baseReportRowSchema.shape,
  expedition_id: z.int(),
  expedition_tribe: tribeSchema,
  expedition_village_name: villageSchema.shape.name,
  expedition_village_x: z.int(),
  expedition_village_y: z.int(),
  loot_wood: resourcesSchema.shape.wood.nullable(),
  loot_clay: resourcesSchema.shape.clay.nullable(),
  loot_iron: resourcesSchema.shape.iron.nullable(),
  loot_wheat: resourcesSchema.shape.wheat.nullable(),
});

export const huntingPartyReportRowSchema = z.strictObject({
  ...expeditionReportRowSchema.shape,
  type: z.literal('huntingParty'),
});

export const gatheringExpeditionReportRowSchema = z.strictObject({
  ...expeditionReportRowSchema.shape,
  type: z.literal('gatheringExpedition'),
});

export const scoutingReportRowSchema = z.strictObject({
  ...baseReportRowSchema.shape,
  type: z.literal('scouting'),
  scouting_id: scoutingReportSchema.shape.scouting.shape.id,
  perspective: reportSideSchema,
  successful: z.int(),
  scouting_target: scoutingReportSchema.shape.scouting.shape.target,
  wood: resourcesSchema.shape.wood.nullable(),
  clay: resourcesSchema.shape.clay.nullable(),
  iron: resourcesSchema.shape.iron.nullable(),
  wheat: resourcesSchema.shape.wheat.nullable(),
  item_id: z.int().nullable(),
  item_amount: z.int().nullable(),
  origin_player_name: playerSchema.shape.name,
  origin_player_slug: playerSchema.shape.slug,
  origin_name: villageSchema.shape.name,
  origin_x: z.int(),
  origin_y: z.int(),
  target_player_name: playerSchema.shape.name,
  target_player_slug: playerSchema.shape.slug,
  target_name: villageSchema.shape.name,
  target_x: z.int(),
  target_y: z.int(),
  attacker_tribe: tribeSchema,
  defender_tribe: tribeSchema,
});

export const unitResearchReportRowSchema = z.strictObject({
  ...baseReportRowSchema.shape,
  type: z.literal('unitResearch'),
  unit_id: unitIdSchema,
  village_name: villageSchema.shape.name,
  village_x: z.int(),
  village_y: z.int(),
});

export const unitImprovementReportRowSchema = z.strictObject({
  ...baseReportRowSchema.shape,
  type: z.literal('unitImprovement'),
  unit_id: unitIdSchema,
  level: z.int().positive(),
  village_name: villageSchema.shape.name,
  village_x: z.int(),
  village_y: z.int(),
});

export const villageFoundedReportRowSchema = z.strictObject({
  ...baseReportRowSchema.shape,
  type: z.literal('villageFounded'),
  origin_tile_id: tileIdSchema,
  target_tile_id: tileIdSchema,
  origin_name: villageSchema.shape.name,
  origin_x: z.int(),
  origin_y: z.int(),
  target_name: villageSchema.shape.name,
  target_x: z.int(),
  target_y: z.int(),
});

export const scheduledConstructionCancellationReportRowSchema = z.strictObject({
  ...baseReportRowSchema.shape,
  type: z.literal('scheduledConstructionCancellation'),
  building_id: buildingIdSchema,
  field_id: z.int(),
  level: z.int().positive(),
  reason: scheduledConstructionCancellationReasonSchema,
  reason_detail_json: z
    .string()
    .transform((value): unknown => JSON.parse(value))
    .pipe(scheduledConstructionCancellationReportSchema.shape.reasonDetail),
  village_name: villageSchema.shape.name,
  village_x: z.int(),
  village_y: z.int(),
});

export const getReportsRowSchema = z.discriminatedUnion('type', [
  battleReportRowSchema,
  adventureReportRowSchema,
  movementReportRowSchema,
  tradeReportRowSchema,
  huntingPartyReportRowSchema,
  gatheringExpeditionReportRowSchema,
  scoutingReportRowSchema,
  unitResearchReportRowSchema,
  unitImprovementReportRowSchema,
  villageFoundedReportRowSchema,
  scheduledConstructionCancellationReportRowSchema,
]);

export const scoutingAttackerUnitRowSchema = z.strictObject({
  unitId: unitIdSchema,
  amountBefore: z.int(),
  amountAfter: z.int(),
});

export const scoutingStructureRowSchema = z.strictObject({
  buildingId: buildingIdSchema,
  level: buildingFieldSchema.shape.level.int(),
});

export const scoutingDefenderRowSchema = z.strictObject({
  role: z.enum(['defender', 'reinforcement']),
  tileId: tileIdSchema,
  unitId: unitIdSchema,
  amount: z.int(),
  tribe: tribeSchema,
  playerName: playerSchema.shape.name,
  playerSlug: playerSchema.shape.slug,
  villageName: villageSchema.shape.name,
  x: z.int(),
  y: z.int(),
});

export const battleReportParticipantIdSchema = z.strictObject({
  id: z.int(),
  tile_id: tileIdSchema,
});

const battleReportParticipantInputSchema = z.strictObject({
  playerId: z.int().positive().nullable(),
  tileId: tileIdSchema,
  units: z.array(battleUnitSchema),
  hero: battleHeroOutcomeSchema.nullable(),
});

export const createNewBattleReportSchema = z.strictObject({
  villageId: z.int().positive(),
  timestamp: z.int().nonnegative(),
  outcome: battleResultIdSchema,
  originTileId: tileIdSchema,
  targetTileId: tileIdSchema,
  isRaid: z.boolean(),
  loot: resourceBundleSchema,
  attackerPoints: z.int().nonnegative(),
  defenderPoints: z.int().nonnegative(),
  loyaltyBefore: battleOutcomeSchema.shape.loyaltyBefore,
  loyaltyAfter: battleOutcomeSchema.shape.loyaltyAfter,
  conquest: battleOutcomeSchema.shape.conquest,
  villageDestroyed: z.boolean(),
  trapsDestroyed: z.int().nonnegative(),
  rescuedUnits: battleOutcomeSchema.shape.rescuedUnits,
  capturedAnimals: battleOutcomeSchema.shape.capturedAnimals,
  stolenItems: battleOutcomeSchema.shape.stolenItems,
  attacker: battleReportParticipantInputSchema,
  defender: battleReportParticipantInputSchema,
  reinforcements: z.array(battleReportParticipantInputSchema),
  siegeResults: z.array(battleSiegeResultSchema),
});
