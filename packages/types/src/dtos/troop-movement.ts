import { z } from 'zod';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { battleCapturedAnimalSchema } from '../models/battle';
import { coordinatesSchema } from '../models/coordinates';
import { troopMovementTypeSchema } from '../models/game-event';
import { resourceBundleSchema } from '../models/resource';
import { tribeSchema } from '../models/tribe';
import { unitIdSchema } from '../models/unit';

const villageTargetTroopMovementTypeSchema = troopMovementTypeSchema.exclude([
  'troopMovementAdventure',
]);

export const tileTroopMovementDtoSchema = z.strictObject({
  id: z.int().positive(),
  type: villageTargetTroopMovementTypeSchema,
  originName: z.string().nullable(),
  originCoordinates: coordinatesSchema,
  targetTileId: tileIdSchema,
  targetName: z.string().nullable(),
  targetCoordinates: coordinatesSchema,
  resolvesAt: z.number(),
});

export const troopMovementDisplayTroopsSchema = z.array(
  z.strictObject({
    unitId: unitIdSchema,
    amount: z.union([z.int().nonnegative(), z.literal('?')]),
  }),
);

export const troopMovementCategorySchema = z.enum([
  'deploymentOutgoing',
  'deploymentIncoming',
  'offensiveMovementOutgoing',
  'offensiveMovementIncoming',
  'adventure',
  'findNewVillage',
]);

export type TroopMovementCategory = z.infer<typeof troopMovementCategorySchema>;

const movementShape = {
  category: troopMovementCategorySchema,
  id: z.int().positive(),
  originatingVillageId: z.int().positive().nullable(),
  originatingVillageName: z.string().nullable(),
  originatingTileId: tileIdSchema,
  playerName: z.string(),
  playerId: z.int().positive(),
  playerTribe: tribeSchema,
  startsAt: z.number(),
  resolvesAt: z.number(),
  troops: troopMovementDisplayTroopsSchema,
};

const targetedMovementShape = {
  ...movementShape,
  targetVillageId: z.int().positive().nullable(),
  targetVillageName: z.string().nullable(),
  targetTileId: tileIdSchema,
};

export const troopMovementItemDtoSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...movementShape,
    type: z.literal('troopMovementAdventure'),
  }),
  z.strictObject({
    ...targetedMovementShape,
    type: troopMovementTypeSchema.extract([
      'troopMovementReinforcements',
      'troopMovementRelocation',
      'troopMovementFindNewVillage',
      'troopMovementAttack',
      'troopMovementRaid',
      'troopMovementAnimalCapture',
      'troopMovementScouting',
      'troopMovementOasisOccupation',
    ]),
  }),
  z.strictObject({
    ...targetedMovementShape,
    type: z.literal('troopMovementReturn'),
    loot: resourceBundleSchema.optional(),
    capturedAnimals: z.array(battleCapturedAnimalSchema).optional(),
  }),
]);

export type TroopMovementItemDto = z.infer<typeof troopMovementItemDtoSchema>;

export const troopMovementStatsItemDtoSchema = z.strictObject({
  type: troopMovementCategorySchema,
  count: z.int().positive(),
  earliestResolvesAt: z.number(),
});

export type TroopMovementStatsItemDto = z.infer<
  typeof troopMovementStatsItemDtoSchema
>;
