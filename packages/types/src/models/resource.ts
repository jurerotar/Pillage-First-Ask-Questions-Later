import { z } from 'zod';

export const resourceBundleSchema = z.tuple([
  z.int().min(0),
  z.int().min(0),
  z.int().min(0),
  z.int().min(0),
]);

export const resourceSchema = z.enum(['wood', 'clay', 'iron', 'wheat']);

export const resourcesSchema = z.strictObject({
  wood: z.number().int().min(0),
  clay: z.number().int().min(0),
  iron: z.number().int().min(0),
  wheat: z.number().int().min(0),
});

export const nonEmptyResourcesSchema = resourcesSchema.refine(
  ({ wood, clay, iron, wheat }) => wood + clay + iron + wheat > 0,
  { message: 'At least one resource must be selected' },
);

export type Resource = z.infer<typeof resourceSchema>;
export type ResourceBundle = z.infer<typeof resourceBundleSchema>;
export type Resources = z.infer<typeof resourcesSchema>;

export const mapResourceBundle = (
  [wood, clay, iron, wheat]: ResourceBundle,
  map: (amount: number) => number,
): ResourceBundle => [map(wood), map(clay), map(iron), map(wheat)];
