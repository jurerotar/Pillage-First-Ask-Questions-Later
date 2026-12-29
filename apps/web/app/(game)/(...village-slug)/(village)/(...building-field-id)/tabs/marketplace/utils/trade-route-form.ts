import type { DefaultValues } from 'react-hook-form';
import { z } from 'zod';
import {
  nonEmptyResourcesSchema,
  resourcesSchema,
} from '@pillage-first/types/models/resource';
import {
  type TradeRoute,
  tradeRouteIntervalCheck,
  tradeRouteScheduleSchema,
  tradeRouteSchema,
} from '@pillage-first/types/models/trade-route';
import type { Village } from '@pillage-first/types/models/village';
import {
  emptyResources,
  getTotalResources,
} from 'app/(game)/(...village-slug)/features/send-resources/utils/resources';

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

const DEFAULT_INTERVAL_HOURS = 24;
const HOUR_IN_MILLISECONDS = 60 * 60 * 1000;

export const getTradeRouteFormValues = (
  route: TradeRoute,
): MarketplaceTradeRouteFormValues => ({
  resources: route.resources,
  minimumResources: route.minimumResources,
  minimumMerchants: route.minimumMerchants,
  targetVillageId: route.targetVillageId,
  startHour: new Date(route.startsAt).getHours(),
  startMinute: new Date(route.startsAt).getMinutes(),
  intervalHours: Math.floor(route.interval / HOUR_IN_MILLISECONDS),
  intervalMinutes: Math.floor((route.interval % HOUR_IN_MILLISECONDS) / 60_000),
});

export const getDefaultTradeRouteFormValues =
  (): DefaultValues<MarketplaceTradeRouteFormValues> => ({
    resources: emptyResources,
    minimumResources: emptyResources,
    minimumMerchants: 0,
    startHour: new Date().getHours(),
    startMinute: 0,
    intervalHours: DEFAULT_INTERVAL_HOURS,
    intervalMinutes: 0,
  });

export const getTradeRouteRequestBody = (
  values: MarketplaceTradeRouteFormValues,
  targetVillages: Pick<Village, 'id' | 'tileId'>[],
) => {
  const targetVillage = targetVillages.find(
    (village) => village.id === values.targetVillageId,
  )!;

  return {
    targetTileId: targetVillage.tileId,
    resources: values.resources,
    minimumResources: values.minimumResources,
    minimumMerchants: values.minimumMerchants,
    startHour: values.startHour,
    startMinute: values.startMinute,
    intervalHours: values.intervalHours,
    intervalMinutes: values.intervalMinutes,
  };
};
