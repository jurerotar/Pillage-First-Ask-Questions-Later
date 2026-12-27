import { z } from 'zod';
import { tradeRouteSchema } from '@pillage-first/types/models/trade-route';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { calculateComputedEffect } from '@pillage-first/utils/game/calculate-computed-effect';
import type { TradeRouteBody } from '../http/controllers/schemas/marketplace-schemas';
import type { CreateEvents } from '../http/events/resolver';
import {
  selectPlayerTradeRouteByIdQuery,
  selectTradeRouteByIdQuery,
  selectTradeRoutesByTileIdQuery,
} from '../queries/trade-route-queries';
import { getMerchantAmount, getTradeRouteContext } from './marketplace';
import { coercedBooleanSchema } from './zod/primitive-schemas';

export const tradeRouteRowSchema = z.strictObject({
  ...tradeRouteSchema.shape,
  resources: z
    .string()
    .transform((value): unknown => JSON.parse(value))
    .pipe(tradeRouteSchema.shape.resources),
  minimumResources: z
    .string()
    .transform((value): unknown => JSON.parse(value))
    .pipe(tradeRouteSchema.shape.minimumResources),
  paused: coercedBooleanSchema,
});

const tradeRouteExecutionRowSchema = tradeRouteRowSchema
  .omit({ nextAt: true, startsAt: true })
  .extend({ sameOwner: coercedBooleanSchema });

const playerTradeRouteRowSchema = tradeRouteRowSchema.pick({
  villageId: true,
  originTileId: true,
  paused: true,
  startsAt: true,
  interval: true,
});

export const getTradeRouteById = (database: DbFacade, routeId: number) => {
  return database.selectObject({
    sql: selectTradeRouteByIdQuery,
    bind: { $route_id: routeId },
    schema: tradeRouteExecutionRowSchema,
  });
};

export const scheduleTradeRoute = (
  createEvents: CreateEvents,
  database: DbFacade,
  routeId: number,
  villageId: number,
  startsAt: number,
) => {
  createEvents<'tradeRoute'>(database, {
    type: 'tradeRoute',
    tradeRouteId: routeId,
    villageId,
    startsAt,
  });
};

export const getTradeRoutes = (
  database: DbFacade,
  tileId: number,
  playerId: number,
) => {
  return database.selectObjects({
    sql: selectTradeRoutesByTileIdQuery,
    bind: { $tile_id: tileId, $player_id: playerId },
    schema: tradeRouteRowSchema,
  });
};

const getNextTradeRouteStartsAt = (startHour: number, startMinute: number) => {
  const now = Date.now();
  const startsAt = new Date(now);
  startsAt.setHours(startHour, startMinute, 0, 0);

  if (startsAt.getTime() <= now) {
    startsAt.setDate(startsAt.getDate() + 1);
  }

  return startsAt.getTime();
};

export const prepareTradeRoute = (
  database: DbFacade,
  tileId: number,
  body: TradeRouteBody,
  playerId: number,
) => {
  const {
    targetTileId,
    resources,
    minimumResources,
    minimumMerchants,
    startHour,
    startMinute,
    intervalHours,
    intervalMinutes,
  } = body;

  const source = getTradeRouteContext(database, tileId, targetTileId);

  if (!source || source.playerId !== playerId) {
    throw new Error('Source village does not belong to player');
  }

  if (source.targetVillageId === null) {
    throw new Error('Target village does not exist');
  }

  if (!source.sameOwner) {
    throw new Error(
      'Target village does not exist or does not belong to player',
    );
  }

  if (source.targetVillageId === source.villageId) {
    throw new Error('Target village must be different from source village');
  }

  const { total: merchantCapacity } = calculateComputedEffect(
    'merchantCapacity',
    source.effects,
    tileId,
  );

  if (
    getMerchantAmount(resources, merchantCapacity) > source.marketplaceLevel
  ) {
    throw new Error('Not enough merchants');
  }

  return {
    villageId: source.villageId,
    targetVillageId: source.targetVillageId,
    resources,
    minimumResources,
    minimumMerchants,
    interval: (intervalHours * 60 + intervalMinutes) * 60 * 1000,
    startsAt: getNextTradeRouteStartsAt(startHour, startMinute),
  };
};

export const requireTradeRoute = (
  database: DbFacade,
  playerId: number,
  routeId: number,
) => {
  const route = database.selectObject({
    sql: selectPlayerTradeRouteByIdQuery,
    bind: { $route_id: routeId, $player_id: playerId },
    schema: playerTradeRouteRowSchema,
  });

  if (!route) {
    throw new Error('Trade route does not exist');
  }

  return route;
};
