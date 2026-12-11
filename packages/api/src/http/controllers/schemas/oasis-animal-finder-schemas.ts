import { z } from 'zod';
import { oasisByAnimalsSearchResultItemDtoSchema } from '@pillage-first/types/dtos/oasis-search';
import { coordinatesSchema } from '@pillage-first/types/models/coordinates';
import { resourceSchema } from '@pillage-first/types/models/resource';
import {
  oasisBonusTypeSchema,
  tileIdSchema,
} from '@pillage-first/types/models/tile';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

export const getOasesWithAnimalsRowSchema = z.strictObject({
  tile_id: tileIdSchema,
  coordinates_x: coordinatesSchema.shape.x,
  coordinates_y: coordinatesSchema.shape.y,
  resource: resourceSchema,
  bonus_type: oasisBonusTypeSchema,
  animals_json: z
    .string()
    .transform((value): unknown => JSON.parse(value))
    .pipe(oasisByAnimalsSearchResultItemDtoSchema.shape.animals),
  distance_squared: numberSchema.nonnegative(),
});
