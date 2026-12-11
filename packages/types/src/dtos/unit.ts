import { z } from 'zod';
import { unitIdSchema } from '../models/unit';

export const unitImprovementDtoSchema = z.strictObject({
  unitId: unitIdSchema,
  level: z.number(),
});

export const researchedUnitDtoSchema = z.strictObject({
  unitId: unitIdSchema,
});
