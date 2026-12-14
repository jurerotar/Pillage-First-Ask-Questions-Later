import { z } from 'zod';
import {
  nonEmptyResourcesSchema,
  resourcesSchema,
} from '@pillage-first/types/models/resource';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import {
  tradeRouteIntervalCheck,
  tradeRouteScheduleSchema,
  tradeRouteSchema,
} from '@pillage-first/types/models/trade-route';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

const resourceTransferPayloadSchema = z.strictObject({
  targetTileId: tileIdSchema,
  resources: resourcesSchema,
});

export const transferResourcesBodySchema = z.strictObject({
  ...resourceTransferPayloadSchema.shape,
  repeatCount: numberSchema.int().min(1).max(5).optional(),
});

export const createTradeRouteBodySchema = z
  .strictObject({
    ...tradeRouteScheduleSchema.shape,
    ...resourceTransferPayloadSchema.shape,
    resources: nonEmptyResourcesSchema,
    minimumMerchants: tradeRouteSchema.shape.minimumMerchants,
    minimumResources: resourcesSchema,
  })
  .check(tradeRouteIntervalCheck);

export type TradeRouteBody = z.infer<typeof createTradeRouteBodySchema>;

export const tradeRoutePathSchema = z.strictObject({
  routeId: z.coerce.number(),
});
