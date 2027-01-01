import { z } from 'zod';
import {
  catapultTargetsSchema,
  scoutingTargetSchema,
} from '@pillage-first/types/models/game-event';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import {
  unitCategorySchema,
  unitIdSchema,
  unitTierSchema,
} from '@pillage-first/types/models/unit';

export const unitSelectionSchema = z.strictObject({
  unitId: unitIdSchema,
  selected: z.coerce.number().int().nonnegative().default(0),
  available: z.number().int().nonnegative(),
  tier: unitTierSchema,
  category: unitCategorySchema,
});

const targetSchema = z.strictObject({
  tileId: z.coerce
    .number({ error: 'Target tile is required' })
    .int({ error: 'Target tile must be an integer' })
    .min(1, { error: 'Target tile is required' })
    .pipe(tileIdSchema),
  x: z.number().int().optional(),
  y: z.number().int().optional(),
});

type TroopSelectionForRefinement = {
  units: { selected: number; available: number }[];
};

export const troopFormChecks = [
  z.refine<TroopSelectionForRefinement>(
    ({ units }) => units.some((unit) => unit.selected > 0),
    { message: 'At least 1 troop must be selected', path: ['units'] },
  ),
  z.refine<TroopSelectionForRefinement>(
    ({ units }) => units.every((unit) => unit.selected <= unit.available),
    {
      message: 'Selected units cannot exceed available count',
      path: ['units'],
    },
  ),
];

export const baseTroopFormSchema = z
  .strictObject({
    units: z.array(unitSelectionSchema),
    target: targetSchema,
  })
  .check(...troopFormChecks);

export const foundNewVillageFormSchema = baseTroopFormSchema
  .refine(
    ({ units }) =>
      units.every(({ selected, tier }) => selected === 0 || tier === 'settler'),
    {
      message: 'Only settlers can be sent to found a new village',
      path: ['units'],
    },
  )
  .refine(
    (data) => {
      let totalSettlers = 0;

      for (const unit of data.units) {
        if (unit.tier === 'settler') {
          totalSettlers += unit.selected;
        }
      }

      return totalSettlers === 3;
    },
    {
      message: 'Exactly 3 settlers are required to found a new village',
      path: ['units'],
    },
  );

export const defaultReinforcementActions = [
  'reinforcement',
  'relocation',
] as const;

export type ReinforcementAction = (typeof defaultReinforcementActions)[number];
export type AllowedReinforcementActions = readonly [
  ReinforcementAction,
  ...ReinforcementAction[],
];

export const reinforcementRelocationFormSchema = z
  .strictObject({
    ...baseTroopFormSchema.shape,
    action: z.enum(defaultReinforcementActions),
  })
  .check(...troopFormChecks);

export const attackRaidFormSchema = z
  .discriminatedUnion('type', [
    z.strictObject({
      ...baseTroopFormSchema.shape,
      type: z.literal('troopMovementScouting'),
      scoutingTarget: scoutingTargetSchema,
    }),
    z.strictObject({
      ...baseTroopFormSchema.shape,
      type: z.literal('troopMovementAttack'),
      catapultTargets: catapultTargetsSchema.optional(),
    }),
    z.strictObject({
      ...baseTroopFormSchema.shape,
      type: z.literal('troopMovementRaid'),
    }),
    z.strictObject({
      ...baseTroopFormSchema.shape,
      type: z.literal('troopMovementAnimalCapture'),
    }),
  ])
  .check(...troopFormChecks);

export type UnitSelection = z.infer<typeof unitSelectionSchema>;
export type BaseTroopFormValues = z.infer<typeof baseTroopFormSchema>;
