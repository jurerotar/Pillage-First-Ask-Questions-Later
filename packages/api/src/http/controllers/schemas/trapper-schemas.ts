import { z } from 'zod';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

export const trapperCageStatsDtoSchema = z.strictObject({
  total: numberSchema,
  free: numberSchema,
  occupied: numberSchema,
});
