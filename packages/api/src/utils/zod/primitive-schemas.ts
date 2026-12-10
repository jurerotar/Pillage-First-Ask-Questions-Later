import { z } from 'zod';

export const coercedBooleanSchema = z.coerce.boolean();
export const numberSchema = z.number();
