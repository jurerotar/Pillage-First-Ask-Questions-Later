import { z } from 'zod';
import { coordinatesSchema } from '@pillage-first/types/models/coordinates';
import { resourceSchema } from '@pillage-first/types/models/resource';
import {
  oasisBonusTypeSchema,
  tileIdSchema,
  tileTypeSchema,
} from '@pillage-first/types/models/tile';
import { villageSchema } from '@pillage-first/types/models/village';

export const farmListDtoSchema = z.strictObject({
  id: z.number(),
  name: z.string(),
  villageId: z.number(),
  targetCount: z.number(),
});

export const farmListTargetDtoSchema = z.strictObject({
  tileId: tileIdSchema,
  type: tileTypeSchema,
  coordinates: coordinatesSchema,
  villageName: villageSchema.shape.name.nullable(),
  resource: resourceSchema.nullable(),
  bonusType: oasisBonusTypeSchema,
});

export const farmListDetailsDtoSchema = z.strictObject({
  ...farmListDtoSchema.shape,
  targets: z.array(farmListTargetDtoSchema),
});

export const updateFarmListDtoSchema = z.strictObject({
  name: z.string().min(1).optional(),
  villageId: z.number().optional(),
});
