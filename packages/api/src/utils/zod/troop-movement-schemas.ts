import { z } from 'zod';
import { heroSchema } from '@pillage-first/types/models/hero';
import { playerSchema } from '@pillage-first/types/models/player';
import { adventureReportSchema } from '@pillage-first/types/models/report';
import { resourceFieldCompositionSchema } from '@pillage-first/types/models/resource-field-composition';
import { tileIdSchema, tileTypeSchema } from '@pillage-first/types/models/tile';
import { playableTribeSchema } from '@pillage-first/types/models/tribe';
import { natureUnitIdSchema } from '@pillage-first/types/models/unit';
import {
  nullableVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';
import { coercedBooleanSchema, numberSchema } from './primitive-schemas';

export const troopTargetRowSchema = z.strictObject({
  tile_type: tileTypeSchema,
  current_village_tile_id: villageSchema.shape.tileId,
  owning_village_id: nullableVillageIdSchema,
  is_player_target: coercedBooleanSchema.nullable(),
});

export const oasisOccupationTargetRowSchema = z.strictObject({
  isOasis: coercedBooleanSchema,
  ownerVillageId: nullableVillageIdSchema,
  ownerTileId: tileIdSchema.nullable(),
  playerId: villageSchema.shape.playerId,
  isOwnOasis: coercedBooleanSchema,
  originTileId: tileIdSchema,
  inRange: coercedBooleanSchema,
});

export const oasisOccupationSlotsRowSchema = z.strictObject({
  ownerHoldings: numberSchema,
  occupiedOases: numberSchema,
  occupiedOasisSlots: numberSchema.nullable(),
});

export const reinforcementTargetRowSchema = z.strictObject({
  tileType: z.enum(['free', 'oasis']),
  villageId: villageSchema.shape.id,
});

export const newVillageFoundationTileRowSchema = z.strictObject({
  resourceFieldComposition: resourceFieldCompositionSchema,
  tribe: playableTribeSchema,
});

export const heroAdventureContextRowSchema = z.strictObject({
  heroId: heroSchema.shape.id,
  playerId: playerSchema.shape.id,
  damageReduction: heroSchema.shape.stats.shape.damageReduction,
  adventureId: adventureReportSchema.shape.adventureId,
});

export const equippedAnimalCagesRowSchema = z.object({
  id: heroSchema.shape.id,
  playerId: playerSchema.shape.id,
  amount: z.number(),
});

export const capturableOasisAnimalsRowSchema = z.object({
  unit: natureUnitIdSchema,
  amount: z.number(),
});
