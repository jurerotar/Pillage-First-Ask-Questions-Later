import { z } from 'zod';
import { speedSchema } from '@pillage-first/types/models/server';
import { coercedBooleanSchema } from '../../../utils/zod/primitive-schemas';

export const celebrationSettingsRowSchema = z.strictObject({
  speed: speedSchema,
  isFree: coercedBooleanSchema,
  isInstant: coercedBooleanSchema,
});

export const celebrationPathSchema = z.strictObject({
  villageId: z.coerce.number().int().positive(),
});
