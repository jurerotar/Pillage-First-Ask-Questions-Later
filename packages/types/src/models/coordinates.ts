import { z } from 'zod';

export const coordinatesSchema = z.strictObject({
  x: z.number(),
  y: z.number(),
});

export const boundedCoordinatesSchema = (halfSize: number) =>
  coordinatesSchema.extend({
    x: coordinatesSchema.shape.x.min(-halfSize).max(halfSize),
    y: coordinatesSchema.shape.y.min(-halfSize).max(halfSize),
  });

export const jsonCoordinatesSchema = z
  .string()
  .transform((value) => JSON.parse(value))
  .pipe(coordinatesSchema);

export type Coordinates = z.infer<typeof coordinatesSchema>;
