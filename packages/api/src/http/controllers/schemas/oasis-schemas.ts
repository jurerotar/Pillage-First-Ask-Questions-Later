import { z } from 'zod';
import { resourceSchema } from '@pillage-first/types/models/resource';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import { nullableVillageIdSchema } from '@pillage-first/types/models/village';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

export const oasisPopulationRowSchema = z.strictObject({
  seed: z.string(),
  resource: resourceSchema,
  clearCount: z.number(),
});

export const oasisReinforcementToReturnSchema = z.strictObject({
  unit_id: unitIdSchema,
  amount: numberSchema.int().min(1),
  source_tile_id: tileIdSchema,
  source_village_id: nullableVillageIdSchema,
});
