import type { z } from 'zod';
import type {
  researchedUnitDtoSchema,
  unitImprovementDtoSchema,
} from '@pillage-first/types/dtos/unit';
import type { getUnitImprovementsRowSchema } from '../schemas/unit-improvement-schemas';
import type { getResearchedUnitsRowSchema } from '../schemas/unit-research-schemas';

export const mapUnitImprovementRowToDto = (
  row: z.infer<typeof getUnitImprovementsRowSchema>,
): z.infer<typeof unitImprovementDtoSchema> => ({
  unitId: row.unit_id,
  level: row.level,
});

export const mapResearchedUnitRowToDto = (
  row: z.infer<typeof getResearchedUnitsRowSchema>,
): z.infer<typeof researchedUnitDtoSchema> => ({ unitId: row.unit_id });
