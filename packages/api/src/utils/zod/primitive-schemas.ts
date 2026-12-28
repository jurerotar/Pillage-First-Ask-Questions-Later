import { z } from 'zod';

export const sqliteBooleanSchema = z.union([z.literal(0), z.literal(1)]);
export const coercedBooleanSchema = z.coerce.boolean();
export const numberSchema = z.number();
