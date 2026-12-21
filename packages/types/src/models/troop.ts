import { z } from 'zod';
import { tileIdSchema } from './tile';
import { unitIdSchema } from './unit';

export const troopSchema = z.strictObject({
  unitId: unitIdSchema,
  amount: z.int().positive(),
  tileId: tileIdSchema,
  sourceTileId: tileIdSchema,
});

export type Troop = z.infer<typeof troopSchema>;

export type TroopLike = Pick<Troop, 'unitId' | 'amount'> &
  Record<string, unknown>;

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
