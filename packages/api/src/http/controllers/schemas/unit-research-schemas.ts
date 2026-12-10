import { z } from 'zod';
import { researchedUnitDtoSchema } from '@pillage-first/types/dtos/unit';
import { villageSchema } from '@pillage-first/types/models/village';

export const getResearchedUnitsRowSchema = z.strictObject({
  unit_id: researchedUnitDtoSchema.shape.unitId,
  village_id: villageSchema.shape.id,
});
