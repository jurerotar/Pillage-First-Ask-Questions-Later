import { z } from 'zod';
import { battleReportBattleDtoSchema } from '../dtos/battle-report';
import { battleSideSchema } from './battle';
import { buildingIdSchema } from './building';
import { combatModeSchema } from './combat';
import { coordinatesSchema } from './coordinates';
import { reinforcementActionSchema, scoutingTargetSchema } from './game-event';
import { resourceBundleSchema } from './resource';
import { tileIdSchema } from './tile';
import { tribeSchema } from './tribe';
import { troopCountSchema } from './troop';
import { unitIdSchema } from './unit';

export const reportTypeSchema = z.enum([
  'battle',
  'adventure',
  'trade',
  'movement',
  'huntingParty',
  'gatheringExpedition',
  'scouting',
  'unitResearch',
  'unitImprovement',
  'villageFounded',
  'scheduledConstructionCancellation',
]);

export const battleResultIdSchema = z.enum([
  'attackerNoLoss',
  'attackerSomeLoss',
  'attackerFullLoss',
  'defenderNoLoss',
  'defenderSomeLoss',
  'defenderFullLoss',
]);

export const reportOutcomeSchema = z.enum([
  ...battleResultIdSchema.options,
  'scoutAttackerNoLoss',
  'scoutAttackerSomeLoss',
  'scoutAttackerFullLoss',
  'scoutDefenderNoLoss',
  'scoutDefenderSomeLoss',
  'scoutDefenderFullLoss',
  'outgoingMerchantsArrived',
  'incomingMerchantsArrived',
  'heroAdventure',
  'troopMovement',
  'huntingParty',
  'gatheringExpedition',
  'unitResearched',
  'unitImproved',
  'villageFounded',
  'scheduledConstructionCancelled',
]);

export const reportTagSchema = z.enum(['read', 'archived']);

export const baseReportSchema = z.strictObject({
  id: z.int(),
  villageId: z.int(),
  timestamp: z.int(),
  type: reportTypeSchema,
  outcome: reportOutcomeSchema,
  tags: z.array(reportTagSchema),
});

const routeLocationsSchema = z.strictObject({
  originName: z.string(),
  originCoordinates: coordinatesSchema,
  targetName: z.string(),
  targetCoordinates: coordinatesSchema,
});
export const battleReportSummarySchema = routeLocationsSchema.extend({
  movementType: combatModeSchema,
});

export const battleReportSchema = z.strictObject({
  ...baseReportSchema.shape,
  type: z.literal('battle'),
  summary: battleReportSummarySchema,
  battle: battleReportBattleDtoSchema,
});

export const adventureReportSchema = z.strictObject({
  ...baseReportSchema.shape,
  type: z.literal('adventure'),
  summary: z.strictObject({
    originPlayerName: z.string(),
    originPlayerSlug: z.string(),
    originVillageName: z.string(),
    originCoordinates: coordinatesSchema,
    tribe: tribeSchema,
  }),
  adventureId: z.int(),
  itemId: z.int().nullable(),
  itemAmount: z.int().positive().nullable(),
  healthBefore: z.number(),
  healthAfter: z.number(),
});

const routeReportSummarySchema = routeLocationsSchema.extend({
  originPlayerName: z.string(),
  originPlayerSlug: z.string(),
  targetPlayerName: z.string(),
  targetPlayerSlug: z.string(),
});

const routeTileShape = {
  originTileId: tileIdSchema,
  targetTileId: tileIdSchema,
};

export const tradeReportSchema = z.strictObject({
  ...baseReportSchema.shape,
  type: z.literal('trade'),
  summary: routeReportSummarySchema,
  trade: z.strictObject({
    id: z.int(),
    ...routeTileShape,
    resources: resourceBundleSchema,
  }),
});

export const movementReportSummarySchema = routeReportSummarySchema.extend({
  targetPlayerName: routeReportSummarySchema.shape.targetPlayerName.nullable(),
  targetPlayerSlug: routeReportSummarySchema.shape.targetPlayerSlug.nullable(),
  movementType: reinforcementActionSchema,
});

export const movementReportUnitSchema = z.strictObject({
  unitId: unitIdSchema,
  amount: z.int(),
});

export const movementReportSchema = z.strictObject({
  ...baseReportSchema.shape,
  type: z.literal('movement'),
  summary: movementReportSummarySchema,
  movement: z.strictObject({
    id: z.int(),
    tribe: tribeSchema,
    ...routeTileShape,
    movementType: movementReportSummarySchema.shape.movementType,
    units: z.array(movementReportUnitSchema),
  }),
});

const expeditionReportSummarySchema = z.strictObject({
  villageName: z.string(),
  villageCoordinates: coordinatesSchema,
});

export const huntingPartyReportSchema = z.strictObject({
  ...baseReportSchema.shape,
  type: z.literal('huntingParty'),
  summary: expeditionReportSummarySchema,
  tribe: z.literal('nature'),
  units: z.array(troopCountSchema),
});

export const gatheringExpeditionReportSchema = z.strictObject({
  ...baseReportSchema.shape,
  type: z.literal('gatheringExpedition'),
  summary: expeditionReportSummarySchema,
  tribe: tribeSchema,
  units: z.array(troopCountSchema),
  loot: resourceBundleSchema,
});

export const scoutingReportSummarySchema = routeReportSummarySchema;

const scoutingTroopsSchema = z.strictObject({
  tribe: tribeSchema,
  units: z.array(movementReportUnitSchema),
});

const scoutingAttackerTroopsSchema = z.strictObject({
  tribe: tribeSchema,
  units: z.array(
    z.strictObject({
      unitId: unitIdSchema,
      amountBefore: z.int(),
      amountAfter: z.int(),
    }),
  ),
});

const scoutingReinforcementSchema = z.strictObject({
  ...scoutingTroopsSchema.shape,
  player: z.strictObject({ name: z.string(), slug: z.string() }),
  village: z.strictObject({ name: z.string(), coordinates: coordinatesSchema }),
});

export const scoutingReportSchema = z.strictObject({
  ...baseReportSchema.shape,
  type: z.literal('scouting'),
  summary: scoutingReportSummarySchema,
  scouting: z.strictObject({
    id: z.int(),
    perspective: battleSideSchema,
    successful: z.boolean(),
    target: scoutingTargetSchema,
    attacker: scoutingAttackerTroopsSchema,
    defender: z.strictObject({
      ...scoutingTroopsSchema.shape,
      reinforcements: z.array(scoutingReinforcementSchema),
    }),
    resources: resourceBundleSchema.nullable(),
    itemId: z.int().nullable(),
    itemAmount: z.int().positive().nullable(),
    defensiveStructures: z.array(
      z.strictObject({
        buildingId: buildingIdSchema,
        level: z.int().nonnegative(),
      }),
    ),
  }),
});

const unitReportSummarySchema = z.strictObject({
  villageId: z.int(),
  villageName: z.string(),
  villageCoordinates: coordinatesSchema,
});

export const unitResearchReportSchema = z.strictObject({
  ...baseReportSchema.shape,
  type: z.literal('unitResearch'),
  summary: unitReportSummarySchema,
  unitId: unitIdSchema,
});

export const unitImprovementReportSchema = z.strictObject({
  ...baseReportSchema.shape,
  type: z.literal('unitImprovement'),
  summary: unitReportSummarySchema,
  unitId: unitIdSchema,
  level: z.int().positive(),
});

export const villageFoundedReportSchema = z.strictObject({
  ...baseReportSchema.shape,
  type: z.literal('villageFounded'),
  summary: routeLocationsSchema,
  ...routeTileShape,
});

export const scheduledConstructionCancellationReasonSchema = z.enum([
  'missing-resources',
  'missing-requirements',
]);

const unmetBuildingRequirementSchema = z.strictObject({
  buildingId: buildingIdSchema,
  requiredLevel: z.int().positive(),
  currentLevel: z.int().nonnegative().nullable(),
});

const scheduledConstructionCancellationReasonDetailSchema =
  z.discriminatedUnion('type', [
    z.strictObject({
      type: z.literal('missing-resources'),
      missingResources: resourceBundleSchema,
    }),
    z.strictObject({
      type: z.literal('missing-requirements'),
      unmetRequirements: z.array(
        z.discriminatedUnion('type', [
          z.strictObject({
            type: z.literal('or'),
            requirements: z.array(unmetBuildingRequirementSchema).min(1),
          }),
          z.strictObject({
            type: z.literal('building'),
            ...unmetBuildingRequirementSchema.shape,
          }),
          z.strictObject({
            type: z.literal('tribe'),
            tribe: tribeSchema,
          }),
          z.strictObject({
            type: z.literal('amount'),
            // null represents an unlimited allowance (Infinity is not JSON-safe).
            amount: z.int().positive().nullable(),
          }),
        ]),
      ),
    }),
  ]);

export const scheduledConstructionCancellationReportSchema = z.strictObject({
  ...baseReportSchema.shape,
  type: z.literal('scheduledConstructionCancellation'),
  summary: unitReportSummarySchema,
  buildingId: buildingIdSchema,
  buildingFieldId: z.int(),
  level: z.int().positive(),
  reason: scheduledConstructionCancellationReasonSchema,
  reasonDetail: scheduledConstructionCancellationReasonDetailSchema,
});

export const reportSchema = z.discriminatedUnion('type', [
  battleReportSchema,
  adventureReportSchema,
  tradeReportSchema,
  movementReportSchema,
  huntingPartyReportSchema,
  gatheringExpeditionReportSchema,
  scoutingReportSchema,
  unitResearchReportSchema,
  unitImprovementReportSchema,
  villageFoundedReportSchema,
  scheduledConstructionCancellationReportSchema,
]);

export type ReportType = z.infer<typeof reportTypeSchema>;
export type ReportTag = z.infer<typeof reportTagSchema>;
export type BattleResultId = z.infer<typeof battleResultIdSchema>;
export type ReportOutcome = z.infer<typeof reportOutcomeSchema>;

export type BattleReportSummary = z.infer<typeof battleReportSummarySchema>;
export type BaseReport = z.infer<typeof baseReportSchema>;
export type Report = z.infer<typeof reportSchema>;
export type BattleReport = z.infer<typeof battleReportSchema>;
export type AdventureReport = z.infer<typeof adventureReportSchema>;
export type TroopMovementReport = z.infer<typeof movementReportSchema>;
export type TradeReport = z.infer<typeof tradeReportSchema>;
export type HuntingPartyReport = z.infer<typeof huntingPartyReportSchema>;
export type GatheringExpeditionReport = z.infer<
  typeof gatheringExpeditionReportSchema
>;
export type ScoutingReport = z.infer<typeof scoutingReportSchema>;
export type UnitResearchReport = z.infer<typeof unitResearchReportSchema>;
export type UnitImprovementReport = z.infer<typeof unitImprovementReportSchema>;
export type VillageFoundedReport = z.infer<typeof villageFoundedReportSchema>;
export type ScheduledConstructionCancellationReason = z.infer<
  typeof scheduledConstructionCancellationReasonSchema
>;
export type ScheduledConstructionCancellationReasonDetail = z.infer<
  typeof scheduledConstructionCancellationReasonDetailSchema
>;
export type ScheduledConstructionCancellationReport = z.infer<
  typeof scheduledConstructionCancellationReportSchema
>;
