import { z } from 'zod';
import { questIdSchema } from '@pillage-first/types/models/quest';
import { nullableVillageIdSchema } from '@pillage-first/types/models/village';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

export const getQuestsRowSchema = z.strictObject({
  quest_id: questIdSchema,
  scope: z.enum(['village', 'global']),
  collected_at: numberSchema.nullable(),
  completed_at: numberSchema.nullable(),
  village_id: nullableVillageIdSchema,
  progress: z.int().nonnegative(),
});
