import { z } from 'zod';
import { buildingIdSchema } from '@pillage-first/types/models/building';
import { buildingFieldSchema } from '@pillage-first/types/models/building-field';
import { numberSchema } from './primitive-schemas';

export const buildingIdRowSchema = z.strictObject({
  id: numberSchema,
  building: buildingIdSchema,
});

export const nullableBuildingLevelSchema =
  buildingFieldSchema.shape.level.nullable();
