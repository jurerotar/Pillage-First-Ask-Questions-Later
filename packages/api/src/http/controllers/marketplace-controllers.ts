import { z } from 'zod';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { tradeRouteSchema } from '@pillage-first/types/models/trade-route';
import {
  deleteTradeRouteEventQuery,
  deleteTradeRouteQuery,
  insertTradeRouteQuery,
  setTradeRoutePausedQuery,
  updateTradeRouteQuery,
} from '../../queries/trade-route-queries';
import { createEvents } from '../../utils/create-event';
import {
  getMerchantAmount,
  getVillageMerchantStatsWithTargetByTileId,
} from '../../utils/marketplace';
import {
  getTradeRoutes,
  prepareTradeRoute,
  requireTradeRoute,
  scheduleTradeRoute,
} from '../../utils/trade-routes';
import { createController } from '../controller';
import { triggerKick } from '../events/scheduler/scheduler-signal';
import {
  createTradeRouteBodySchema,
  tradeRoutePathSchema,
  transferResourcesBodySchema,
} from './schemas/marketplace-schemas';

export const transferResources = createController(
  '/tiles/:tileId/transfer-resources',
  'post',
  {
    summary: 'Transfer resources between player villages',
    requestParams: {
      path: z.strictObject({
        tileId: z.coerce.number().pipe(tileIdSchema),
      }),
    },
    requestBody: transferResourcesBodySchema,
  },
)(
  ({
    database,
    context: { playerId },
    path: { tileId },
    body: { targetTileId, resources, repeatCount = 1 },
  }) => {
    database.transaction((db) => {
      const {
        villageId,
        playerId: ownerId,
        merchantCapacity,
        targetVillageId,
      } = getVillageMerchantStatsWithTargetByTileId(db, tileId, targetTileId);

      if (ownerId !== playerId) {
        throw new Error('Source village does not belong to player');
      }

      if (targetVillageId === null) {
        throw new Error('Target village does not exist');
      }

      const merchantAmount = getMerchantAmount(resources, merchantCapacity);

      createEvents<'resourceTransfer'>(db, {
        type: 'resourceTransfer',
        villageId,
        targetVillageId,
        originTileId: tileId,
        targetTileId,
        resources,
        merchantAmount,
        repeatRemaining: repeatCount - 1,
        repeatResources: resources,
      });
    });
  },
);

export const listTradeRoutes = createController('/tiles/:tileId/trade-routes', {
  summary: 'Get saved marketplace trade routes',
  requestParams: {
    path: z.strictObject({
      tileId: z.coerce.number().pipe(tileIdSchema),
    }),
  },
  response: z.array(tradeRouteSchema),
})(({ database, context: { playerId }, path: { tileId } }) => {
  return getTradeRoutes(database, tileId, playerId);
});

export const createTradeRoute = createController(
  '/tiles/:tileId/trade-routes',
  'post',
  {
    summary: 'Create a marketplace trade route',
    requestParams: {
      path: z.strictObject({
        tileId: z.coerce.number().pipe(tileIdSchema),
      }),
    },
    requestBody: createTradeRouteBodySchema,
  },
)(({ database, context: { playerId }, path: { tileId }, body }) => {
  database.transaction((db) => {
    const prepared = prepareTradeRoute(db, tileId, body, playerId);

    const routeId = db.selectValue({
      sql: insertTradeRouteQuery,
      bind: {
        $village_id: prepared.villageId,
        $target_village_id: prepared.targetVillageId,
        $resources: JSON.stringify(prepared.resources),
        $minimum_resources: JSON.stringify(prepared.minimumResources),
        $minimum_merchants: prepared.minimumMerchants,
        $interval: prepared.interval,
        $starts_at: prepared.startsAt,
      },
      schema: tradeRouteSchema.shape.id,
    })!;

    scheduleTradeRoute(
      createEvents,
      db,
      routeId,
      prepared.villageId,
      prepared.startsAt,
    );
  });
});

export const updateTradeRoute = createController(
  '/trade-routes/:routeId',
  'patch',
  {
    summary: 'Update a marketplace trade route',
    requestParams: { path: tradeRoutePathSchema },
    requestBody: createTradeRouteBodySchema,
  },
)(({ database, context: { playerId }, path: { routeId }, body }) => {
  database.transaction((db) => {
    const route = requireTradeRoute(db, playerId, routeId);

    const prepared = prepareTradeRoute(db, route.originTileId, body, playerId);

    db.exec({
      sql: updateTradeRouteQuery,
      bind: {
        $route_id: routeId,
        $target_village_id: prepared.targetVillageId,
        $resources: JSON.stringify(prepared.resources),
        $minimum_resources: JSON.stringify(prepared.minimumResources),
        $minimum_merchants: prepared.minimumMerchants,
        $interval: prepared.interval,
        $starts_at: prepared.startsAt,
      },
    });

    db.exec({
      sql: deleteTradeRouteEventQuery,
      bind: { $route_id: routeId },
    });

    if (!route.paused) {
      scheduleTradeRoute(
        createEvents,
        db,
        routeId,
        route.villageId,
        prepared.startsAt,
      );
    }
  });

  triggerKick();
});

export const setTradeRoutePaused = createController(
  '/trade-routes/:routeId/paused',
  'patch',
  {
    summary: 'Pause or resume a marketplace trade route',
    requestParams: { path: tradeRoutePathSchema },
    requestBody: z.strictObject({ paused: z.boolean() }),
  },
)(
  ({
    database,
    context: { playerId },
    path: { routeId },
    body: { paused },
  }) => {
    database.transaction((db) => {
      const route = requireTradeRoute(db, playerId, routeId);

      if (route.paused === paused) {
        return;
      }

      db.exec({
        sql: setTradeRoutePausedQuery,
        bind: { $route_id: routeId, $paused: Number(paused) },
      });

      if (paused) {
        db.exec({
          sql: deleteTradeRouteEventQuery,
          bind: { $route_id: routeId },
        });
      } else {
        const now = Date.now();
        const startsAt =
          route.startsAt > now
            ? route.startsAt
            : route.startsAt +
              (Math.floor((now - route.startsAt) / route.interval) + 1) *
                route.interval;

        scheduleTradeRoute(
          createEvents,
          db,
          routeId,
          route.villageId,
          startsAt,
        );
      }
    });

    triggerKick();
  },
);

export const deleteTradeRoute = createController(
  '/trade-routes/:routeId',
  'delete',
  {
    summary: 'Delete a marketplace trade route',
    requestParams: { path: tradeRoutePathSchema },
  },
)(({ database, context: { playerId }, path: { routeId } }) => {
  database.transaction((db) => {
    requireTradeRoute(db, playerId, routeId);

    db.exec({
      sql: deleteTradeRouteEventQuery,
      bind: { $route_id: routeId },
    });

    db.exec({
      sql: deleteTradeRouteQuery,
      bind: { $route_id: routeId },
    });
  });

  triggerKick();
});
