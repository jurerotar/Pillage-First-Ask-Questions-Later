import { z } from 'zod';
import {
  battleHeroOutcomeSchema,
  battleSchema,
  battleTroopsSchema,
} from './battle';
import { buildingIdSchema } from './building';
import { playerSchema } from './player';
import { tribeSchema } from './tribe';
import { unitIdSchema } from './unit';
import { villageSchema } from './village';

export const combatModeSchema = z.enum(['attack', 'raid']);

const improvementLevelSchema = z.int().min(0).max(20);

const combatCatapultTargetSchema = z.strictObject({
  buildingId: z.union([buildingIdSchema, z.literal('random')]),
  level: z.int().min(1).max(100),
});

const combatTroopSchema = z.strictObject({
  unitId: unitIdSchema,
  amount: z.int().nonnegative(),
  smithyImprovementLevel: improvementLevelSchema,
});

export const combatHeroStatsSchema = z.strictObject({
  health: z.int().min(1).max(100),
  // Effective values include equipment bonuses; the engine must not add them again.
  attackPower: z.int().nonnegative(),
  damageReduction: z.int().nonnegative(),
  experienceModifier: z.int().nonnegative(),
  natarianAttackBonus: z.int().nonnegative(),
  // Tenths of a percent, matching heroes.attack_bonus / defence_bonus in the DB.
  attackBonus: z.int().min(0).max(200),
  defenceBonus: z.int().min(0).max(200),
  mounted: z.boolean(),
});

export const combatParticipantSchema = z
  .strictObject({
    // Database player/village IDs; null denotes an unassigned simulator identity.
    ownerId: playerSchema.shape.id.int().positive().nullable(),
    homeVillageId: villageSchema.shape.id.int().positive().nullable(),
    tribe: tribeSchema,
    troops: z.array(combatTroopSchema),
    // A zero-count HERO row does not participate.
    heroStats: combatHeroStatsSchema.nullable(),
  })
  .superRefine(({ troops, heroStats }, ctx) => {
    let heroes = 0;
    for (const troop of troops) {
      if (troop.unitId === 'HERO') {
        heroes += troop.amount;
      }
    }

    if ((heroes === 0) !== (heroStats === null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['heroStats'],
        message:
          heroes === 0
            ? 'Hero stats must be null when no hero participates'
            : 'A participating hero requires stats',
      });
    }

    if (heroes > 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['troops'],
        message: 'A contingent can include at most one hero',
      });
    }
  });

const combatParticipantResultSchema = z.strictObject({
  ...battleTroopsSchema.omit({ id: true }).shape,
  hero: battleHeroOutcomeSchema.omit({ heroId: true }).nullable(),
});

export const combatAttackerVillageSchema = z.strictObject({
  // A positive Brewery level implies an active celebration.
  breweryLevel: improvementLevelSchema,
});

export const combatDefenderVillageSchema = z.strictObject({
  wallLevel: z.int().nonnegative(),
  residenceLevel: z.int().nonnegative(),
  stonemasonLevel: improvementLevelSchema.optional(),
  trapCount: z.int().nonnegative(),
});

export const combatResultSchema = z.strictObject({
  ...battleSchema.omit({ id: true }).shape,
  attacker: combatParticipantResultSchema,
  defender: z.strictObject({
    ...combatParticipantResultSchema.shape,
    reinforcements: z.array(
      z.strictObject({
        ...combatParticipantResultSchema.shape,
        id: z.string(),
      }),
    ),
  }),
});

export type CombatHeroStats = z.infer<typeof combatHeroStatsSchema>;
export type CombatMode = z.infer<typeof combatModeSchema>;
export type CombatParticipant = z.infer<typeof combatParticipantSchema>;
export type CombatResult = z.infer<typeof combatResultSchema>;
export type CombatTroop = z.infer<typeof combatTroopSchema>;
export type CombatCatapultTarget = z.infer<typeof combatCatapultTargetSchema>;

export const combatInputSchema = z
  .strictObject({
    combatMode: combatModeSchema,
    catapultTargets: z.array(combatCatapultTargetSchema).max(2).optional(),
    attacker: combatParticipantSchema.safeExtend({
      village: combatAttackerVillageSchema,
    }),
    defender: combatParticipantSchema.safeExtend({
      village: combatDefenderVillageSchema.extend({
        wallLevel: combatDefenderVillageSchema.shape.wallLevel.max(20),
        residenceLevel:
          combatDefenderVillageSchema.shape.residenceLevel.max(20),
        trapCount: combatDefenderVillageSchema.shape.trapCount.max(10_000),
      }),
      reinforcements: z.array(
        combatParticipantSchema.safeExtend({
          id: z.string(),
          village: z.undefined().optional(),
        }),
      ),
    }),
  })
  .superRefine(({ attacker, defender }, ctx) => {
    const heroOwners = new Set<number>();
    const participants = [
      { participant: attacker, path: ['attacker'] },
      { participant: defender, path: ['defender'] },
      ...defender.reinforcements.map((participant, index) => ({
        participant,
        path: ['defender', 'reinforcements', index],
      })),
    ];

    for (const { participant, path } of participants) {
      if (participant.heroStats === null || participant.ownerId === null) {
        continue;
      }

      if (heroOwners.has(participant.ownerId)) {
        ctx.addIssue({
          code: 'custom',
          path: [...path, 'troops'],
          message: 'A player can have at most one participating hero',
        });
      }

      heroOwners.add(participant.ownerId);
    }
  });

export type CombatInput = z.infer<typeof combatInputSchema>;
