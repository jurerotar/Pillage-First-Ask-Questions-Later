import { z } from 'zod';

export const farmListFormSchema = z.strictObject({
  name: z.string().min(1, 'Name is required'),
  villageId: z.coerce.number<string>().int().positive('Village is required'),
});

export type FarmListFormValues = z.infer<typeof farmListFormSchema>;
