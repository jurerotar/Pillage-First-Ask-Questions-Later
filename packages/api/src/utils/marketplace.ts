import { z } from 'zod';
import { merchantsMap } from '@pillage-first/game-assets/merchants';
import type { Resources } from '@pillage-first/types/models/resource';
import { speedSchema } from '@pillage-first/types/models/server';
import { tribeSchema } from '@pillage-first/types/models/tribe';
import {
  nullableVillageIdSchema,
  type Village,
  villageSchema,
} from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { calculateComputedEffect } from '@pillage-first/utils/game/calculate-computed-effect';
import { calculateDistanceBetweenTiles } from '@pillage-first/utils/map';
import { getEffectIds } from '../cache/effect-id-cache';
import {
  selectMarketplaceVillageByIdQuery,
  selectMerchantMovementStatsByVillageIdQuery,
  selectTradeRouteContextQuery,
  selectVillageMerchantStatsByVillageIdQuery,
  selectVillageMerchantStatsWithTargetByTileIdQuery,
} from '../queries/marketplace-queries';
import { apiEffectsJsonSchema } from './zod/effect-schemas';
import { coercedBooleanSchema, numberSchema } from './zod/primitive-schemas';

const marketplaceVillageSchema = z.strictObject({
  tileId: villageSchema.shape.tileId,
  playerId: villageSchema.shape.playerId,
});

const marketplaceVillageMerchantStatsSchema = z.strictObject({
  ...marketplaceVillageSchema.shape,
  marketplaceLevel: numberSchema,
  usedMerchantAmount: numberSchema,
  effects: apiEffectsJsonSchema,
});

const marketplaceVillageMerchantStatsWithTargetSchema = z.strictObject({
  villageId: villageSchema.shape.id,
  playerId: villageSchema.shape.playerId,
  targetVillageId: nullableVillageIdSchema,
  effects: apiEffectsJsonSchema,
});

const tradeRouteContextSchema =
  marketplaceVillageMerchantStatsWithTargetSchema.extend({
    sameOwner: coercedBooleanSchema,
    marketplaceLevel: numberSchema,
  });

const merchantMovementStatsSchema = z.strictObject({
  tribe: tribeSchema,
  mapSize: numberSchema,
  speed: speedSchema,
});

export const getMarketplaceVillage = (
  database: DbFacade,
  villageId: Village['id'],
) =>
  database.selectObject({
    sql: selectMarketplaceVillageByIdQuery,
    bind: {
      $village_id: villageId,
    },
    schema: marketplaceVillageSchema,
  });

export const getTradeRouteContext = (
  database: DbFacade,
  tileId: Village['tileId'],
  targetTileId: Village['tileId'],
) =>
  database.selectObject({
    sql: selectTradeRouteContextQuery,
    bind: {
      $merchantCapacity: getEffectIds(database).merchantCapacity,
      $tile_id: tileId,
      $target_tile_id: targetTileId,
    },
    schema: tradeRouteContextSchema,
  });

export const getTotalResourceAmount = (resources: Resources) => {
  return resources.wood + resources.clay + resources.iron + resources.wheat;
};

export const getMerchantAmount = (
  resources: Resources,
  merchantCapacity: number,
) => {
  return Math.ceil(getTotalResourceAmount(resources) / merchantCapacity);
};

export const getMerchantMovementDurationByVillageId = (
  database: DbFacade,
  villageId: Village['id'],
  originTileId: number,
  targetTileId: number,
) => {
  const { tribe, mapSize, speed } = database.selectObject({
    sql: selectMerchantMovementStatsByVillageIdQuery,
    bind: {
      $village_id: villageId,
    },
    schema: merchantMovementStatsSchema,
  })!;
  const { merchantSpeed } = merchantsMap.get(tribe)!;

  const distance = calculateDistanceBetweenTiles(
    originTileId,
    targetTileId,
    mapSize,
  );

  return (distance / (merchantSpeed * speed)) * 3_600_000;
};

export const getVillageMerchantStats = (
  database: DbFacade,
  villageId: Village['id'],
) => {
  const row = database.selectObject({
    sql: selectVillageMerchantStatsByVillageIdQuery,
    bind: {
      $merchantCapacity: getEffectIds(database).merchantCapacity,
      $village_id: villageId,
    },
    schema: marketplaceVillageMerchantStatsSchema,
  })!;

  return {
    tileId: row.tileId,
    playerId: row.playerId,
    marketplaceLevel: row.marketplaceLevel,
    usedMerchantAmount: row.usedMerchantAmount,
    merchantCapacity: calculateComputedEffect(
      'merchantCapacity',
      row.effects,
      row.tileId,
    ).total,
  };
};

export const getVillageMerchantStatsWithTargetByTileId = (
  database: DbFacade,
  tileId: Village['tileId'],
  targetTileId: Village['tileId'],
) => {
  const row = database.selectObject({
    sql: selectVillageMerchantStatsWithTargetByTileIdQuery,
    bind: {
      $merchantCapacity: getEffectIds(database).merchantCapacity,
      $tile_id: tileId,
      $target_tile_id: targetTileId,
    },
    schema: marketplaceVillageMerchantStatsWithTargetSchema,
  })!;

  return {
    villageId: row.villageId,
    playerId: row.playerId,
    targetVillageId: row.targetVillageId,
    merchantCapacity: calculateComputedEffect(
      'merchantCapacity',
      row.effects,
      tileId,
    ).total,
  };
};
