import { z } from 'zod';
import {
  nonEmptyResourcesSchema,
  resourcesSchema,
} from '@pillage-first/types/models/resource';
import {
  tradeRouteIntervalCheck,
  tradeRouteScheduleSchema,
  tradeRouteSchema,
} from '@pillage-first/types/models/trade-route';
import { getTotalResources } from 'app/(game)/(...village-slug)/features/send-resources/utils/resources';

const tradeRouteFormSchema = z
  .strictObject({
    ...tradeRouteScheduleSchema.shape,
    startMinute: tradeRouteScheduleSchema.shape.startMinute.unwrap(),
    intervalMinutes: tradeRouteScheduleSchema.shape.intervalMinutes.unwrap(),
    targetVillageId: z.number().int().positive(),
    resources: nonEmptyResourcesSchema,
    minimumResources: resourcesSchema,
    minimumMerchants: tradeRouteSchema.shape.minimumMerchants,
  })
  .check(tradeRouteIntervalCheck);

export type MarketplaceTradeRouteFormValues = z.infer<
  typeof tradeRouteFormSchema
>;

export const createTradeRouteFormSchema = (
  targetVillageIds: number[],
  totalCapacity: number,
) =>
  tradeRouteFormSchema
    .refine(
      ({ targetVillageId }) => targetVillageIds.includes(targetVillageId),
      { message: 'Select a target village', path: ['targetVillageId'] },
    )
    .refine(({ resources }) => getTotalResources(resources) <= totalCapacity, {
      message: 'Not enough merchant capacity',
      path: ['resources'],
    });
