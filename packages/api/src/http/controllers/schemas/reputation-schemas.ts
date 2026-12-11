import { z } from 'zod';
import { factionSchema } from '@pillage-first/types/models/faction';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

export const getReputationsRowSchema = z.strictObject({
  faction: factionSchema,
  reputation: numberSchema,
});
