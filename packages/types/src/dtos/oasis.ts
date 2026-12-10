import { z } from 'zod';
import { villageSchema } from '@pillage-first/types/models/village';
import { coordinatesSchema } from '../models/coordinates';
import { resourceSchema } from '../models/resource';
import { oasisBonusTypeSchema } from '../models/tile';

export const oasisDtoSchema = z.strictObject({
  id: z.number(),
  coordinates: coordinatesSchema,
  resource: resourceSchema,
  bonusType: oasisBonusTypeSchema,
});

export const occupiableOasisDtoSchema = z.strictObject({
  oasis: oasisDtoSchema,
  village: z
    .strictObject({
      id: villageSchema.shape.id,
      name: villageSchema.shape.name,
      slug: villageSchema.shape.slug,
      coordinates: villageSchema.shape.coordinates,
    })
    .nullable(),
  player: z
    .strictObject({
      id: z.number(),
      name: z.string(),
      slug: z.string(),
    })
    .nullable(),
});
