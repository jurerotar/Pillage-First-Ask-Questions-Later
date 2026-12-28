import { z } from 'zod';
import { tileIdSchema } from './tile';
import { natureUnitIdSchema, unitIdSchema } from './unit';

export const capturableAnimalSchema = z.object({
  unit: natureUnitIdSchema,
  amount: z.number(),
});
export type CapturableAnimal = z.infer<typeof capturableAnimalSchema>;

export const troopCountSchema = z.strictObject({
  unitId: unitIdSchema,
  amount: z.int().positive(),
});

export type TroopCount = z.infer<typeof troopCountSchema>;

export const troopSchema = troopCountSchema.extend({
  tileId: tileIdSchema,
  sourceTileId: tileIdSchema,
});

export type Troop = z.infer<typeof troopSchema>;

export type TroopLike = TroopCount & Record<string, unknown>;

export const troopAmountsSchema = z.partialRecord(
  unitIdSchema,
  troopSchema.shape.amount,
);

export const nonEmptyTroopAmountsSchema = troopAmountsSchema.refine(
  (troops) => Object.keys(troops).length > 0,
  'At least one troop must be selected',
);

export type TroopAmounts = z.infer<typeof troopAmountsSchema>;

export const troopEntries = (troops: TroopAmounts) => {
  return Object.entries(troops) as [Troop['unitId'], number][];
};

export const getTroopAmount = (troops: TroopAmounts) => {
  let total = 0;

  for (const amount of Object.values(troops)) {
    total += amount;
  }

  return total;
};
