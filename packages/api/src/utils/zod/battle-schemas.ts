import { z } from 'zod';
import { battleParticipantRoleSchema } from '@pillage-first/types/models/battle';
import { combatHeroStatsSchema } from '@pillage-first/types/models/combat';
import { scoutingReportSchema } from '@pillage-first/types/models/report';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { tribeSchema } from '@pillage-first/types/models/tribe';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import { heroHealthRegenerationRowSchema } from './hero-schemas';
import { coercedBooleanSchema, numberSchema } from './primitive-schemas';

export const combatParticipantRowSchema = z.strictObject({
  tribe: tribeSchema,
  improvement: numberSchema,
  role: battleParticipantRoleSchema,
  tile_id: tileIdSchema,
  player_id: villageSchema.shape.playerId.nullable(),
  unit_id: unitIdSchema.nullable(),
  amount: numberSchema.nullable(),
});

export const combatDefensesSchema = z.strictObject({
  wallLevel: numberSchema,
  residenceLevel: numberSchema,
  stonemasonLevel: numberSchema,
});

export const combatHeroRowSchema = combatHeroStatsSchema
  .extend(heroHealthRegenerationRowSchema.shape)
  .extend({ id: numberSchema, mounted: coercedBooleanSchema });

export const scoutingTargetRowSchema = z.strictObject({
  villageId: villageSchema.shape.id.nullable(),
  wallLevel: numberSchema,
  defensiveStructures: z
    .string()
    .transform((value) => JSON.parse(value))
    .pipe(scoutingReportSchema.shape.scouting.shape.defensiveStructures),
});

export type ScoutingTargetRow = z.infer<typeof scoutingTargetRowSchema>;
