import { z } from 'zod';
import { coordinatesSchema } from '@pillage-first/types/models/coordinates';
import { buildingFieldSchema } from './building-field';
import { resourcesSchema } from './resource';
import { resourceFieldCompositionSchema } from './resource-field-composition';
import { tileIdSchema } from './tile';

export const villageSizeSchema = z.enum([
  'xxs',
  'xs',
  'sm',
  'md',
  'lg',
  'xl',
  '2xl',
  '3xl',
  '4xl',
]);

export type VillageSize = z.infer<typeof villageSizeSchema>;

export const villageSchema = z.strictObject({
  id: z.number(),
  tileId: tileIdSchema,
  playerId: z.number(),
  name: z.string(),
  slug: z.string(),
  coordinates: coordinatesSchema,
  lastUpdatedAt: z.number(),
  resources: resourcesSchema,
  resourceFieldComposition: resourceFieldCompositionSchema,
  buildingFields: z.array(buildingFieldSchema),
});

export const nullableVillageIdSchema = villageSchema.shape.id.nullable();
export const integerVillageIdSchema = villageSchema.shape.id.int();
export const positiveVillageIdSchema = integerVillageIdSchema.positive();

export type Village = z.infer<typeof villageSchema>;
