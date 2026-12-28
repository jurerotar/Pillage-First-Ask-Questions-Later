import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { villageSchema } from '@pillage-first/types/models/village';
import { selectVillageIdByTileIdQuery } from '../../../queries/village-queries';
import { insertEvents } from '../../../utils/insert-events';
import {
  getMarketplaceVillage,
  getMerchantAmount,
  getMerchantMovementDurationByVillageId,
  getTotalResourceAmount,
  getVillageMerchantStats,
} from '../../../utils/marketplace';
import { insertTradeReport } from '../../../utils/report';
import { addResourceSiteResourcesAt } from '../../../utils/resource-site';
import { defineEventResolver, type Resolver } from '../resolver';

const resolveResourceTransfer: Resolver<GameEvent<'resourceTransfer'>> = (
  database,
  event,
  createEvents,
) => {
  const {
    villageId,
    targetVillageId,
    originTileId,
    targetTileId,
    resources,
    merchantAmount,
    repeatRemaining,
    repeatResources,
    resolvesAt,
  } = event;

  const disbandAfterDelivery = event.onArrival === 'deliverAndDisband';
  const affectedTileIds = [originTileId, targetTileId];

  if (event.onArrival === 'disband') {
    return { affectedVillageIds: [], affectedTileIds };
  }

  if (event.onArrival === 'returnWithCargo') {
    // The cargo was paid for at departure. A new shipment would charge it again.
    const { onArrival, ...outbound } = event;
    const returning: GameEvent<'resourceTransfer'> = {
      ...outbound,
      originTileId: targetTileId,
      targetTileId: originTileId,
      targetVillageId: villageId,
      startsAt: resolvesAt,
      resolvesAt: resolvesAt + event.duration,
      repeatRemaining: 0,
    };

    insertEvents(database, [returning]);

    return { affectedVillageIds: [villageId], affectedTileIds };
  }

  if (getTotalResourceAmount(resources) === 0) {
    if (repeatRemaining > 0) {
      const nextTargetVillageId = database.selectValue({
        sql: selectVillageIdByTileIdQuery,
        bind: { $tile_id: originTileId },
        schema: villageSchema.shape.id,
      });

      if (nextTargetVillageId != null) {
        try {
          const { merchantCapacity } = getVillageMerchantStats(
            database,
            villageId,
          );
          const nextMerchantAmount = getMerchantAmount(
            repeatResources,
            merchantCapacity,
          );

          createEvents<'resourceTransfer'>(database, {
            type: 'resourceTransfer',
            villageId,
            targetVillageId: nextTargetVillageId,
            originTileId: targetTileId,
            targetTileId: originTileId,
            resources: repeatResources,
            merchantAmount: nextMerchantAmount,
            startsAt: resolvesAt,
            repeatRemaining: repeatRemaining - 1,
            repeatResources,
          });

          return {
            affectedVillageIds: [villageId, nextTargetVillageId],
            affectedTileIds: [originTileId, targetTileId],
          };
        } catch {
          // Repeated merchant transfers stop when the next leg cannot start.
        }
      }
    }

    return {
      affectedVillageIds: [villageId],
      affectedTileIds: [originTileId, targetTileId],
    };
  }

  addResourceSiteResourcesAt(database, targetTileId, resolvesAt, [
    resources.wood,
    resources.clay,
    resources.iron,
    resources.wheat,
  ]);

  // A loaded transfer back to its own village is a refund, not a fresh delivery.
  if (targetVillageId === villageId) {
    return { affectedVillageIds: [villageId], affectedTileIds };
  }

  const playerVillageIds = database.selectValues({
    sql: `
      SELECT id FROM villages
      WHERE id IN ($origin_village_id, $target_village_id)
        AND player_id = $player_id;
    `,
    bind: {
      $origin_village_id: disbandAfterDelivery ? null : villageId,
      $target_village_id: targetVillageId,
      $player_id: PLAYER_ID,
    },
    schema: villageSchema.shape.id,
  });

  const ownsOriginVillage = playerVillageIds.some((id) => id === villageId);

  const ownsTargetVillage = playerVillageIds.some(
    (id) => id === targetVillageId,
  );

  if (ownsOriginVillage && !ownsTargetVillage) {
    insertTradeReport(database, {
      villageId,
      timestamp: resolvesAt,
      outcome: 'outgoingMerchantsArrived',
      originTileId,
      targetTileId,
      resources,
    });
  }

  if (ownsTargetVillage) {
    insertTradeReport(database, {
      villageId: targetVillageId,
      timestamp: resolvesAt,
      outcome: 'incomingMerchantsArrived',
      originTileId,
      targetTileId,
      resources,
    });
  }

  if (disbandAfterDelivery) {
    return { affectedVillageIds: [targetVillageId], affectedTileIds };
  }

  createEvents<'resourceTransfer'>(database, {
    type: 'resourceTransfer',
    villageId,
    targetVillageId: villageId,
    originTileId: targetTileId,
    targetTileId: originTileId,
    resources: {
      wood: 0,
      clay: 0,
      iron: 0,
      wheat: 0,
    },
    merchantAmount,
    startsAt: resolvesAt,
    repeatRemaining,
    repeatResources,
  });

  return {
    affectedVillageIds: [villageId, targetVillageId],
    affectedTileIds: [originTileId, targetTileId],
  };
};

export const resourceTransferResolver = defineEventResolver<'resourceTransfer'>(
  (database, event) => ({
    validate: () => {
      const totalResourceAmount = getTotalResourceAmount(event.resources);
      const isReturnTransfer = totalResourceAmount === 0;

      if (isReturnTransfer) {
        if (event.targetVillageId !== event.villageId) {
          return ['Merchant return must target the source village'];
        }

        const village = getMarketplaceVillage(database, event.villageId);

        if (!village) {
          return ['Target village does not exist or does not belong to player'];
        }

        if (event.targetTileId !== village.tileId) {
          return ['Merchant return target tile must be source village'];
        }

        return [];
      }

      const {
        tileId,
        playerId,
        merchantCapacity,
        marketplaceLevel,
        usedMerchantAmount,
      } = getVillageMerchantStats(database, event.villageId);

      const targetVillage = getMarketplaceVillage(
        database,
        event.targetVillageId,
      );

      if (!targetVillage || targetVillage.playerId !== playerId) {
        return ['Target village does not exist or does not belong to player'];
      }

      if (targetVillage.tileId !== event.targetTileId) {
        return ['Target tile does not belong to target village'];
      }

      if (event.targetVillageId === event.villageId) {
        return ['Target village must be different from source village'];
      }

      if (tileId !== event.originTileId) {
        return ['Origin tile does not belong to source village'];
      }

      const merchantAmount = getMerchantAmount(
        event.resources,
        merchantCapacity,
      );

      if (event.merchantAmount !== merchantAmount) {
        return ['Invalid merchant amount'];
      }

      if (merchantAmount > marketplaceLevel - usedMerchantAmount) {
        return ['Not enough free merchants'];
      }

      return [];
    },
    cost: () => {
      const { wood, clay, iron, wheat } = event.resources;

      return [wood, clay, iron, wheat];
    },
    duration: () => {
      return getMerchantMovementDurationByVillageId(
        database,
        event.villageId,
        event.originTileId,
        event.targetTileId,
      );
    },
    chargeAt: (startsAt) => startsAt,
  }),
  resolveResourceTransfer,
);
