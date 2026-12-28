import { z } from 'zod';
import { troopSchema } from '../models/troop';

export const troopDtoSchema = troopSchema.extend({ amount: z.number() });
