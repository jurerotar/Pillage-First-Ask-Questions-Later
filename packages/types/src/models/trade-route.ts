import { z } from 'zod';
import { nonEmptyResourcesSchema, resourcesSchema } from './resource';

const intervalSchema = z.strictObject({
  intervalHours: z.number().int().min(0),
  intervalMinutes: z.number().int().min(0).max(59).default(0),
});

export const tradeRouteIntervalCheck = z.refine<z.infer<typeof intervalSchema>>(
  ({ intervalHours, intervalMinutes }) =>
    intervalHours * 60 + intervalMinutes > 0,
  { message: 'Interval must be at least 1 minute', path: ['intervalMinutes'] },
);

export const tradeRouteScheduleSchema = z
  .strictObject({
    startHour: z.number().int().min(0).max(23),
    startMinute: z.number().int().min(0).max(59).default(0),
    ...intervalSchema.shape,
  })
  .check(tradeRouteIntervalCheck);

export const tradeRouteSchema = z.strictObject({
  id: z.number(),
  villageId: z.number(),
  targetVillageId: z.number(),
  originTileId: z.number(),
  targetTileId: z.number(),
  resources: resourcesSchema,
  minimumResources: resourcesSchema,
  minimumMerchants: z.number().int().min(0),
  interval: z.number(),
  startsAt: z.number(),
  paused: z.boolean(),
  nextAt: z.number().nullable(),
});

export const tradeRouteInputSchema = tradeRouteScheduleSchema.safeExtend({
  resources: nonEmptyResourcesSchema,
  minimumResources: tradeRouteSchema.shape.minimumResources,
  minimumMerchants: tradeRouteSchema.shape.minimumMerchants,
});

export type TradeRoute = z.infer<typeof tradeRouteSchema>;
