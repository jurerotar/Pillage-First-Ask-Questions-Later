import { z } from 'zod';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import { numberSchema } from './primitive-schemas';

export const getTileTroopsSchema = z.strictObject({
  unit_id: unitIdSchema,
  amount: numberSchema,
  tile_id: tileIdSchema,
  source_tile_id: tileIdSchema,
});
