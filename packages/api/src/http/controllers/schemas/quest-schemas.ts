import { z } from 'zod';
import {
  baseQuestSchema,
  questIdSchema,
} from '@pillage-first/types/models/quest';
import { nullableVillageIdSchema } from '@pillage-first/types/models/village';

export const getQuestsRowSchema = z.strictObject({
  quest_id: questIdSchema,
  scope: baseQuestSchema.shape.scope,
  collected_at: baseQuestSchema.shape.collectedAt,
  completed_at: baseQuestSchema.shape.completedAt,
  village_id: nullableVillageIdSchema,
  progress: baseQuestSchema.shape.progress,
});
