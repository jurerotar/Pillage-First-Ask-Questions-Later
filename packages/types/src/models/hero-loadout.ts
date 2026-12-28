import { z } from 'zod';

export const heroLoadoutSlotSchema = z.enum([
  'head',
  'horse',
  'torso',
  'legs',
  'boots',
  'right-hand',
  'left-hand',
  'consumable',
]);

export type HeroLoadoutSlot = z.infer<typeof heroLoadoutSlotSchema>;
export const heroItemAmountSchema = z.strictObject({
  itemId: z.number(),
  amount: z.number(),
});

export const heroLoadoutSchema = heroItemAmountSchema.extend({
  slot: heroLoadoutSlotSchema,
  amount: z.number().min(1),
});
