import { z } from 'zod';
import {
  farmListDtoSchema,
  farmListTargetDtoSchema,
} from '@pillage-first/types/dtos/farm-list';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { nonEmptyTroopAmountsSchema } from '@pillage-first/types/models/troop';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

export const farmListSchema = farmListDtoSchema;

export const updateFarmListSchema = z.strictObject({
  name: z.string().min(1).optional(),
  villageId: numberSchema.optional(),
});

export const farmListTargetRowSchema = z.strictObject({
  tile_id: farmListTargetDtoSchema.shape.tileId,
  type: farmListTargetDtoSchema.shape.type,
  coordinates_x: farmListTargetDtoSchema.shape.coordinates.shape.x,
  coordinates_y: farmListTargetDtoSchema.shape.coordinates.shape.y,
  village_name: farmListTargetDtoSchema.shape.villageName,
  resource: farmListTargetDtoSchema.shape.resource,
  bonus_type: farmListTargetDtoSchema.shape.bonusType,
  troops: z
    .string()
    .transform((value): unknown => JSON.parse(value))
    .pipe(farmListTargetDtoSchema.shape.troops),
});

export const createFarmListSchema = z.strictObject({
  name: z.string().min(1),
});

export const addTileToFarmListSchema = z.strictObject({
  tileId: tileIdSchema,
  troops: nonEmptyTroopAmountsSchema,
});
