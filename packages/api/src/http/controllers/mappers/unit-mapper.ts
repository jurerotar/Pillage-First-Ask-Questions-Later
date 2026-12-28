import type { z } from 'zod';
import type { unitImprovementDtoSchema } from '@pillage-first/types/dtos/unit';
import type { getUnitImprovementsRowSchema } from '../schemas/unit-improvement-schemas';

export const mapUnitImprovementRowToDto = (
  row: z.infer<typeof getUnitImprovementsRowSchema>,
): z.infer<typeof unitImprovementDtoSchema> => ({
  unitId: row.unit_id,
  level: row.level,
});
