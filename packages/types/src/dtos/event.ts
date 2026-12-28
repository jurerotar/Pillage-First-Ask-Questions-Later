import { z } from 'zod';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { buildingIdSchema } from '../models/building';
import { troopTrainingDurationEffectIdSchema } from '../models/effect';
import {
  baseGameEventSchema,
  catapultTargetsSchema,
  returnMovementTypeSchema,
  scoutingTargetSchema,
  troopMovementTypeSchema,
} from '../models/game-event';
import { resourceBundleSchema, resourcesSchema } from '../models/resource';
import {
  nonEmptyTroopAmountsSchema,
  troopAmountsSchema,
} from '../models/troop';
import { unitIdSchema } from '../models/unit';

// Base shape for API events; specific event types add extra fields via looseObject
export const baseEventDtoSchema = z.looseObject(baseGameEventSchema.shape);

const optionalTimingSchema = {
  startsAt: baseGameEventSchema.shape.startsAt.optional(),
  duration: baseGameEventSchema.shape.duration.nonnegative().optional(),
};

const villageEventSchema = {
  villageId: z.int().positive(),
  ...optionalTimingSchema,
};

const buildingEventSchema = {
  ...villageEventSchema,
  buildingFieldId: z.int().positive(),
  buildingId: buildingIdSchema,
  level: z.int().nonnegative(),
  previousLevel: z.int().nonnegative(),
};

export const troopMovementPayloadSchema = z.strictObject({
  troops: troopAmountsSchema,
  originTileId: tileIdSchema,
  targetTileId: tileIdSchema,
});

const troopMovementEventSchema = {
  ...villageEventSchema,
  ...troopMovementPayloadSchema.shape,
  catapultTargets: catapultTargetsSchema.optional(),
};

const merchantMovementEventSchema = {
  ...villageEventSchema,
  originTileId: tileIdSchema,
  targetTileId: tileIdSchema,
  targetVillageId: z.int().positive(),
  resources: resourcesSchema,
};

const resourceTransferEventSchema = {
  ...merchantMovementEventSchema,
  merchantAmount: z.int().positive(),
  repeatRemaining: z.number().int().min(0).max(4),
  repeatResources: resourcesSchema,
};

const productionBatchShape = {
  batchId: z.string().min(1),
  amount: z.int().positive(),
};

export const createEventDtoSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('buildingConstruction'),
    ...buildingEventSchema,
  }),
  z.strictObject({
    type: z.literal('buildingLevelChange'),
    ...buildingEventSchema,
  }),
  z.strictObject({
    type: z.literal('buildingDestruction'),
    ...buildingEventSchema,
  }),
  z.strictObject({
    type: z.literal('troopTraining'),
    ...villageEventSchema,
    ...productionBatchShape,
    unitId: unitIdSchema,
    durationEffectId: troopTrainingDurationEffectIdSchema,
    buildingId: buildingIdSchema,
  }),
  z.strictObject({
    type: z.literal('unitResearch'),
    ...villageEventSchema,
    unitId: unitIdSchema,
  }),
  z.strictObject({
    type: z.literal('unitImprovement'),
    ...villageEventSchema,
    unitId: unitIdSchema,
    level: z.int().positive().max(20),
  }),
  z.strictObject({
    type: z.literal('animalCageProduction'),
    ...villageEventSchema,
    ...productionBatchShape,
  }),
  z.strictObject({
    type: z.literal('trapperCageProduction'),
    ...villageEventSchema,
    ...productionBatchShape,
  }),
  z.strictObject({
    type: z.literal('huntersLodgeHunt'),
    ...villageEventSchema,
    huntingPartyLevel: z.int().positive(),
  }),
  z.strictObject({
    type: z.literal('gatherersHutGatheringTrip'),
    ...villageEventSchema,
    troops: nonEmptyTroopAmountsSchema,
  }),
  z.strictObject({
    type: troopMovementTypeSchema.exclude([
      'troopMovementReturn',
      'troopMovementScouting',
    ]),
    ...troopMovementEventSchema,
    troops: nonEmptyTroopAmountsSchema,
  }),
  z.strictObject({
    type: z.literal('troopMovementScouting'),
    ...troopMovementEventSchema,
    troops: nonEmptyTroopAmountsSchema,
    scoutingTarget: scoutingTargetSchema,
  }),
  z.strictObject({
    type: z.literal('troopMovementReturn'),
    ...troopMovementEventSchema,
    originalMovementType: returnMovementTypeSchema,
    loot: resourceBundleSchema.optional(),
  }),
  z.strictObject({
    type: z.literal('oasisRepopulation'),
    villageId: z.null(),
    oasisTileId: tileIdSchema,
    ...optionalTimingSchema,
  }),
  z.strictObject({
    type: z.literal('heroRevival'),
    ...villageEventSchema,
  }),
  z.strictObject({
    type: z.literal('resourceTransfer'),
    ...resourceTransferEventSchema,
  }),
  z.strictObject({
    type: z.literal('tradeRoute'),
    ...villageEventSchema,
    tradeRouteId: z.int().positive(),
  }),
]);

export type CreateEventDto = z.infer<typeof createEventDtoSchema>;
