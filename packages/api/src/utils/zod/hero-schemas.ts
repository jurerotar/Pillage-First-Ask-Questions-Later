import { z } from 'zod';
import { heroSchema } from '@pillage-first/types/models/hero';
import { numberSchema } from './primitive-schemas';

export const heroHealthRegenerationRowSchema = z.strictObject({
  health: heroSchema.shape.stats.shape.health,
  nextHealthRegenerationAt: heroSchema.shape.nextHealthRegenerationAt,
  healthRegeneration: heroSchema.shape.stats.shape.healthRegeneration,
  speed: numberSchema,
});
