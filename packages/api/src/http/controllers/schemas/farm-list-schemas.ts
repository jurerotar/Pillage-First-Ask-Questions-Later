import { z } from 'zod';
import { farmListDtoSchema } from '@pillage-first/types/dtos/farm-list';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

export const farmListSchema = farmListDtoSchema;

export const updateFarmListSchema = z.strictObject({
  name: z.string().min(1).optional(),
  villageId: numberSchema.optional(),
});

export const farmListDetailsRowSchema = farmListSchema
  .pick({
    name: true,
    villageId: true,
  })
  .extend({
    tileIds: z
      .string()
      .transform((value): unknown => JSON.parse(value))
      .pipe(z.array(tileIdSchema)),
  });

export const createFarmListSchema = z.strictObject({
  name: z.string().min(1),
});

export const addTileToFarmListSchema = z.strictObject({
  tileId: tileIdSchema,
});
