import { z } from 'zod';
import {
  type ResourceBundle,
  type Resources,
  resourcesSchema,
} from '@pillage-first/types/models/resource';
import { villageSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { calculateComputedEffect } from '@pillage-first/utils/game/calculate-computed-effect';
import { calculateCurrentAmount } from '@pillage-first/utils/game/calculate-current-resources';
import { getEffectIds } from '../cache/effect-id-cache';
import { selectResourceEffectsByTileIdQuery } from '../queries/effect-queries';
import {
  selectResourceSiteResourcesByTileIdQuery,
  updateResourceSiteResourcesByTileIdToValuesQuery,
} from '../queries/resource-site-queries';
import { resourceEffectsJsonSchema } from './zod/effect-schemas';

type CalculateResourceSiteResourcesAtReturn = {
  hourlyProduction: Resources;
  currentWood: number;
  currentIron: number;
  currentClay: number;
  currentWheat: number;
  warehouseCapacity: number;
  granaryCapacity: number;
  timestamp: number;
  lastEffectiveWoodUpdate: number;
  lastEffectiveClayUpdate: number;
  lastEffectiveIronUpdate: number;
  lastEffectiveWheatUpdate: number;
  previousWood: number;
  previousClay: number;
  previousIron: number;
  previousWheat: number;
  previousUpdatedAt: number;
};

const resourceSiteStateSchema = z.strictObject({
  ...resourcesSchema.shape,
  last_updated_at: villageSchema.shape.lastUpdatedAt,
});

export const assessResourceCost = (
  {
    currentWood,
    currentClay,
    currentIron,
    currentWheat,
  }: CalculateResourceSiteResourcesAtReturn,
  [wood, clay, iron, wheat]: ResourceBundle,
) => {
  const missingResources: ResourceBundle = [
    Math.max(0, wood - currentWood),
    Math.max(0, clay - currentClay),
    Math.max(0, iron - currentIron),
    Math.max(0, wheat - currentWheat),
  ];

  return {
    canAfford: missingResources.every((amount) => amount === 0),
    missingResources,
  };
};

export const calculateResourceSiteResourcesAt = (
  database: DbFacade,
  tileId: number,
  timestamp: number,
): CalculateResourceSiteResourcesAtReturn => {
  const ids = getEffectIds(database);

  const effects = database.selectValue({
    sql: selectResourceEffectsByTileIdQuery,
    bind: {
      $tile_id: tileId,
      $warehouseCapacity: ids.warehouseCapacity,
      $granaryCapacity: ids.granaryCapacity,
      $woodProduction: ids.woodProduction,
      $clayProduction: ids.clayProduction,
      $ironProduction: ids.ironProduction,
      $wheatProduction: ids.wheatProduction,
      $unitWheatConsumption: ids.unitWheatConsumption,
    },
    schema: resourceEffectsJsonSchema,
  })!;

  const { total: warehouseCapacity } = calculateComputedEffect(
    'warehouseCapacity',
    effects,
    tileId,
  );
  const { total: granaryCapacity } = calculateComputedEffect(
    'granaryCapacity',
    effects,
    tileId,
  );
  const { total: woodProduction } = calculateComputedEffect(
    'woodProduction',
    effects,
    tileId,
  );
  const { total: clayProduction } = calculateComputedEffect(
    'clayProduction',
    effects,
    tileId,
  );
  const { total: ironProduction } = calculateComputedEffect(
    'ironProduction',
    effects,
    tileId,
  );
  const { total: wheatProduction } = calculateComputedEffect(
    'wheatProduction',
    effects,
    tileId,
  );

  const { wood, clay, iron, wheat, last_updated_at } = database.selectObject({
    sql: selectResourceSiteResourcesByTileIdQuery,
    bind: { $tile_id: tileId },
    schema: resourceSiteStateSchema,
  })!;

  const {
    currentAmount: currentWood,
    lastEffectiveUpdate: lastEffectiveWoodUpdate,
  } = calculateCurrentAmount({
    lastKnownResourceAmount: wood,
    lastUpdatedAt: last_updated_at,
    hourlyProduction: woodProduction,
    storageCapacity: warehouseCapacity,
    timestamp,
  });
  const {
    currentAmount: currentClay,
    lastEffectiveUpdate: lastEffectiveClayUpdate,
  } = calculateCurrentAmount({
    lastKnownResourceAmount: clay,
    lastUpdatedAt: last_updated_at,
    hourlyProduction: clayProduction,
    storageCapacity: warehouseCapacity,
    timestamp,
  });
  const {
    currentAmount: currentIron,
    lastEffectiveUpdate: lastEffectiveIronUpdate,
  } = calculateCurrentAmount({
    lastKnownResourceAmount: iron,
    lastUpdatedAt: last_updated_at,
    hourlyProduction: ironProduction,
    storageCapacity: warehouseCapacity,
    timestamp,
  });
  const {
    currentAmount: currentWheat,
    lastEffectiveUpdate: lastEffectiveWheatUpdate,
  } = calculateCurrentAmount({
    lastKnownResourceAmount: wheat,
    lastUpdatedAt: last_updated_at,
    hourlyProduction: wheatProduction,
    storageCapacity: granaryCapacity,
    timestamp,
  });

  return {
    hourlyProduction: {
      wood: woodProduction,
      clay: clayProduction,
      iron: ironProduction,
      wheat: wheatProduction,
    },
    currentWood,
    currentIron,
    currentClay,
    currentWheat,
    warehouseCapacity,
    granaryCapacity,
    timestamp,
    lastEffectiveWoodUpdate,
    lastEffectiveClayUpdate,
    lastEffectiveIronUpdate,
    lastEffectiveWheatUpdate,
    previousWood: wood,
    previousClay: clay,
    previousIron: iron,
    previousWheat: wheat,
    previousUpdatedAt: last_updated_at,
  };
};

export const updateResourceSiteResourcesAt = (
  database: DbFacade,
  tileId: number,
  timestamp: number,
): void => {
  const {
    currentWood,
    currentClay,
    currentIron,
    currentWheat,
    lastEffectiveWoodUpdate,
    lastEffectiveClayUpdate,
    lastEffectiveIronUpdate,
    lastEffectiveWheatUpdate,
    previousWood,
    previousClay,
    previousIron,
    previousWheat,
    previousUpdatedAt,
  } = calculateResourceSiteResourcesAt(database, tileId, timestamp);

  const latestTick = Math.max(
    lastEffectiveWoodUpdate,
    lastEffectiveClayUpdate,
    lastEffectiveIronUpdate,
    lastEffectiveWheatUpdate,
  );

  const hasChanges =
    currentWood !== previousWood ||
    currentClay !== previousClay ||
    currentIron !== previousIron ||
    currentWheat !== previousWheat ||
    latestTick !== previousUpdatedAt;

  if (!hasChanges) {
    return;
  }

  database.exec({
    sql: updateResourceSiteResourcesByTileIdToValuesQuery,
    bind: {
      $tile_id: tileId,
      $wood: currentWood,
      $clay: currentClay,
      $iron: currentIron,
      $wheat: currentWheat,
      $updated_at: latestTick,
    },
  });
};

export const addResourceSiteResourcesAt = (
  database: DbFacade,
  tileId: number,
  timestamp: number,
  resourcesToAdd: number[],
): void => {
  const {
    currentWood,
    currentClay,
    currentIron,
    currentWheat,
    warehouseCapacity,
    granaryCapacity,
  } = calculateResourceSiteResourcesAt(database, tileId, timestamp);

  const [addWood, addClay, addIron, addWheat] = resourcesToAdd;

  const newWood = Math.min(currentWood + addWood, warehouseCapacity);
  const newClay = Math.min(currentClay + addClay, warehouseCapacity);
  const newIron = Math.min(currentIron + addIron, warehouseCapacity);
  const newWheat = Math.min(currentWheat + addWheat, granaryCapacity);

  database.exec({
    sql: updateResourceSiteResourcesByTileIdToValuesQuery,
    bind: {
      $tile_id: tileId,
      $wood: newWood,
      $clay: newClay,
      $iron: newIron,
      $wheat: newWheat,
      $updated_at: timestamp,
    },
  });
};

export const subtractResourceSiteResourcesAt = <
  ResourcesToSubtract extends readonly number[],
>(
  database: DbFacade,
  tileId: number,
  timestamp: number,
  getResourcesToSubtract: (
    currentResources: CalculateResourceSiteResourcesAtReturn,
  ) => ResourcesToSubtract,
): ResourcesToSubtract => {
  const currentResources = calculateResourceSiteResourcesAt(
    database,
    tileId,
    timestamp,
  );
  const { currentWood, currentClay, currentIron, currentWheat } =
    currentResources;

  const resourcesToSubtract = getResourcesToSubtract(currentResources);

  const [subWood = 0, subClay = 0, subIron = 0, subWheat = 0] =
    resourcesToSubtract;

  const newWood = Math.max(currentWood - subWood, 0);
  const newClay = Math.max(currentClay - subClay, 0);
  const newIron = Math.max(currentIron - subIron, 0);
  const newWheat = Math.max(currentWheat - subWheat, 0);

  database.exec({
    sql: updateResourceSiteResourcesByTileIdToValuesQuery,
    bind: {
      $tile_id: tileId,
      $wood: newWood,
      $clay: newClay,
      $iron: newIron,
      $wheat: newWheat,
      $updated_at: timestamp,
    },
  });

  return resourcesToSubtract;
};
