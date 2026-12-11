import { z } from 'zod';
import { unitImprovementDtoSchema } from '@pillage-first/types/dtos/unit';

export const getUnitImprovementsRowSchema = z.strictObject({
  unit_id: unitImprovementDtoSchema.shape.unitId,
  level: unitImprovementDtoSchema.shape.level,
});
