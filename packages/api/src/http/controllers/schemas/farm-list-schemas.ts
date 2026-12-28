import { z } from 'zod';
import { farmListDtoSchema } from '@pillage-first/types/dtos/farm-list';
import { tileIdSchema } from '@pillage-first/types/models/tile';

export const farmListDetailsRowSchema = farmListDtoSchema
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
