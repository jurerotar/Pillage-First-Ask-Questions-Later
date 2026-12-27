import { z } from 'zod';

export const celebrationPathSchema = z.strictObject({
  villageId: z.coerce.number().int().positive(),
});
