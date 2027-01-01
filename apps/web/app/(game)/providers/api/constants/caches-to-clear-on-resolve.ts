import type { QueryKey } from '@tanstack/react-query';
import type { EventApiNotificationEvent } from '@pillage-first/types/api-events';
import type { GameEventType } from '@pillage-first/types/models/game-event';
import {
  adventurePointsCacheKey,
  collectableQuestCountCacheKey,
  culturePointsCacheKey,
  currentVillageCacheKey,
  effectsCacheKey,
  eventsCacheKey,
  farmListsCacheKey,
  gatherersHutExpeditionsCacheKey,
  heroCacheKey,
  heroInventoryCacheKey,
  heroLoadoutCacheKey,
  loyaltyCacheKey,
  oasisAnimalFinderCacheKey,
  occupiableOasisInRangeCacheKey,
  questsCacheKey,
  reportListingsCacheKey,
  scheduledBuildingUpgradesCacheKey,
  sentReinforcementsCacheKey,
  tilesCacheKey,
  tileTroopsCacheKey,
  tradeRoutesCacheKey,
  trapperCagesCacheKey,
  troopMovementsCacheKey,
  unitImprovementCacheKey,
  unitResearchCacheKey,
  villageListingCacheKey,
  villageTroopsCacheKey,
  villageUnitCountCacheKey,
  woundedTroopsCacheKey,
} from 'app/(game)/constants/query-keys';

type HandlerFor<K extends GameEventType> = (
  event: EventApiNotificationEvent<K>,
) => QueryKey[];

type Handlers = {
  [K in GameEventType]: HandlerFor<K>;
};

const getVillageUnitCountQueryKeys = (
  villageIds: EventApiNotificationEvent['affectedVillageIds'],
) => {
  return villageIds.flatMap((villageId) => {
    return villageId === null ? [] : [[villageUnitCountCacheKey, villageId]];
  });
};

export const cachesToClearOnResolve: Handlers = {
  buildingConstruction: ({ affectedVillageIds }) => {
    return [
      [currentVillageCacheKey],
      ...affectedVillageIds.flatMap((villageId) => [
        [questsCacheKey, villageId],
        [eventsCacheKey, 'buildingConstruction', villageId],
        [eventsCacheKey, 'buildingLevelChange', villageId],
      ]),
    ];
  },
  buildingLevelChange: ({
    affectedVillageIds,
    affectedTileIds,
    buildingId,
  }) => {
    return [
      [culturePointsCacheKey],
      [currentVillageCacheKey],
      [effectsCacheKey],
      ...(buildingId === 'TRAPPER'
        ? affectedVillageIds.map((villageId) => [
            trapperCagesCacheKey,
            villageId,
          ])
        : []),
      ...(buildingId === 'RESIDENCE'
        ? affectedTileIds.map((tileId) => [loyaltyCacheKey, tileId])
        : []),
      ...affectedVillageIds.flatMap((villageId) => [
        [questsCacheKey, villageId],
        [collectableQuestCountCacheKey, villageId],
        [eventsCacheKey, 'buildingLevelChange', villageId],
        [scheduledBuildingUpgradesCacheKey, villageId],
      ]),
    ];
  },
  buildingDestruction: ({
    affectedVillageIds,
    affectedTileIds,
    buildingId,
  }) => {
    return [
      [culturePointsCacheKey],
      [currentVillageCacheKey],
      [effectsCacheKey],
      ...(buildingId === 'TRAPPER'
        ? affectedVillageIds.map((villageId) => [
            trapperCagesCacheKey,
            villageId,
          ])
        : []),
      ...(buildingId === 'RESIDENCE'
        ? affectedTileIds.map((tileId) => [loyaltyCacheKey, tileId])
        : []),
      ...affectedVillageIds.flatMap((villageId) => [
        [questsCacheKey, villageId],
        [eventsCacheKey, 'buildingDestruction', villageId],
      ]),
    ];
  },
  troopTraining: ({ affectedVillageIds, affectedTileIds }) => {
    return [
      [effectsCacheKey],
      ...getVillageUnitCountQueryKeys(affectedVillageIds),
      ...affectedTileIds.map((tileId) => [villageTroopsCacheKey, tileId]),
      ...affectedVillageIds.flatMap((villageId) => [
        [eventsCacheKey, 'troopTraining', villageId],
      ]),
    ];
  },
  troopMovementReinforcements: ({ affectedVillageIds, affectedTileIds }) => {
    return [
      [currentVillageCacheKey],
      [reportListingsCacheKey],
      [effectsCacheKey],
      [troopMovementsCacheKey],
      ...getVillageUnitCountQueryKeys(affectedVillageIds),
      ...affectedTileIds.flatMap((tileId) => [
        [villageTroopsCacheKey, tileId],
        [sentReinforcementsCacheKey, tileId],
      ]),
    ];
  },
  troopMovementRelocation: ({ affectedVillageIds, affectedTileIds }) => {
    return [
      [currentVillageCacheKey],
      [reportListingsCacheKey],
      [effectsCacheKey],
      [troopMovementsCacheKey],
      ...getVillageUnitCountQueryKeys(affectedVillageIds),
      ...affectedTileIds.map((tileId) => [villageTroopsCacheKey, tileId]),
    ];
  },
  troopMovementReturn: ({
    affectedVillageIds,
    affectedTileIds,
    originalMovementType,
    troops,
  }) => {
    return [
      ...(originalMovementType === 'troopMovementAnimalCapture' &&
      Object.keys(troops).some((unit) => unit !== 'HERO')
        ? [[reportListingsCacheKey]]
        : []),
      [heroCacheKey],
      [currentVillageCacheKey],
      [troopMovementsCacheKey],
      ...getVillageUnitCountQueryKeys(affectedVillageIds),
      ...affectedTileIds.flatMap((tileId) => [
        [villageTroopsCacheKey, tileId],
        [sentReinforcementsCacheKey, tileId],
      ]),
    ];
  },
  troopMovementFindNewVillage: ({ affectedVillageIds }) => {
    return [
      [reportListingsCacheKey],
      [culturePointsCacheKey],
      [currentVillageCacheKey],
      [villageListingCacheKey],
      [tilesCacheKey],
      [effectsCacheKey],
      [troopMovementsCacheKey],
      ...getVillageUnitCountQueryKeys(affectedVillageIds),
    ];
  },
  oasisRepopulation: ({ affectedTileIds }) => [
    [oasisAnimalFinderCacheKey],
    ...affectedTileIds.map((tileId) => [tileTroopsCacheKey, tileId]),
  ],
  troopMovementAttack: ({ affectedVillageIds, affectedTileIds }) => {
    return [
      [woundedTroopsCacheKey],
      [currentVillageCacheKey],
      [reportListingsCacheKey],
      [loyaltyCacheKey],
      [tilesCacheKey],
      [effectsCacheKey],
      [troopMovementsCacheKey],
      [occupiableOasisInRangeCacheKey],
      ...getVillageUnitCountQueryKeys(affectedVillageIds),
      ...affectedTileIds.map((tileId) => [villageTroopsCacheKey, tileId]),
    ];
  },
  troopMovementRaid: ({ affectedVillageIds, affectedTileIds }) => {
    return [
      [woundedTroopsCacheKey],
      [currentVillageCacheKey],
      [reportListingsCacheKey],
      [effectsCacheKey],
      [troopMovementsCacheKey],
      ...getVillageUnitCountQueryKeys(affectedVillageIds),
      ...affectedTileIds.map((tileId) => [villageTroopsCacheKey, tileId]),
    ];
  },
  troopMovementScouting: ({ affectedVillageIds }) => [
    [reportListingsCacheKey],
    [troopMovementsCacheKey],
    ...getVillageUnitCountQueryKeys(affectedVillageIds),
  ],
  troopMovementAnimalCapture: ({ affectedVillageIds, affectedTileIds }) => [
    [reportListingsCacheKey],
    [questsCacheKey],
    [collectableQuestCountCacheKey],
    [heroLoadoutCacheKey],
    [heroCacheKey],
    [heroInventoryCacheKey],
    [oasisAnimalFinderCacheKey],
    [troopMovementsCacheKey],
    ...getVillageUnitCountQueryKeys(affectedVillageIds),
    ...affectedTileIds.map((tileId) => [tileTroopsCacheKey, tileId]),
    ...affectedTileIds.map((tileId) => [villageTroopsCacheKey, tileId]),
  ],
  troopMovementOasisOccupation: ({ affectedVillageIds, affectedTileIds }) => {
    return [
      [woundedTroopsCacheKey],
      [occupiableOasisInRangeCacheKey],
      [oasisAnimalFinderCacheKey],
      ...affectedTileIds.flatMap((tileId) => [
        [loyaltyCacheKey, tileId],
        [tileTroopsCacheKey, tileId],
        [villageTroopsCacheKey, tileId],
      ]),
      [farmListsCacheKey],
      [heroCacheKey],
      [reportListingsCacheKey],
      [tilesCacheKey],
      [currentVillageCacheKey],
      [effectsCacheKey],
      [troopMovementsCacheKey],
      ...getVillageUnitCountQueryKeys(affectedVillageIds),
    ];
  },
  troopMovementAdventure: () => {
    return [
      [heroCacheKey],
      [adventurePointsCacheKey],
      [heroInventoryCacheKey],
      [reportListingsCacheKey],
      [effectsCacheKey],
      [troopMovementsCacheKey],
      [questsCacheKey],
      [collectableQuestCountCacheKey],
    ];
  },
  unitResearch: ({ affectedVillageIds }) => {
    return [
      [reportListingsCacheKey],
      ...affectedVillageIds.flatMap((villageId) => [
        [unitResearchCacheKey, villageId],
        [eventsCacheKey, 'unitResearch', villageId],
      ]),
    ];
  },
  unitImprovement: () => {
    return [
      [reportListingsCacheKey],
      [unitImprovementCacheKey],
      [eventsCacheKey, 'unitImprovement'],
    ];
  },
  animalCageProduction: ({ affectedVillageIds }) => {
    return [
      [heroInventoryCacheKey],
      ...affectedVillageIds.flatMap((villageId) => [
        [eventsCacheKey, 'animalCageProduction', villageId],
      ]),
    ];
  },
  trapperCageProduction: ({ affectedVillageIds }) => {
    return [
      ...affectedVillageIds.flatMap((villageId) => [
        [trapperCagesCacheKey, villageId],
        [eventsCacheKey, 'trapperCageProduction', villageId],
      ]),
    ];
  },
  huntersLodgeHunt: ({ affectedVillageIds, affectedTileIds }) => {
    return [
      [questsCacheKey],
      [collectableQuestCountCacheKey],
      [currentVillageCacheKey],
      [reportListingsCacheKey],
      ...affectedTileIds.map((tileId) => [villageTroopsCacheKey, tileId]),
      ...affectedVillageIds.flatMap((villageId) => [
        [eventsCacheKey, 'huntersLodgeHunt', villageId],
      ]),
    ];
  },
  heroRevival: ({ affectedVillageIds, affectedTileIds }) => {
    return [
      [heroCacheKey],
      [effectsCacheKey],
      ...affectedTileIds.map((tileId) => [villageTroopsCacheKey, tileId]),
      ...affectedVillageIds.flatMap((villageId) => [
        [eventsCacheKey, 'heroRevival', villageId],
      ]),
    ];
  },
  gatherersHutGatheringTrip: ({ affectedVillageIds, affectedTileIds }) => {
    return [
      [questsCacheKey],
      [collectableQuestCountCacheKey],
      [currentVillageCacheKey],
      [reportListingsCacheKey],
      ...getVillageUnitCountQueryKeys(affectedVillageIds),
      ...affectedTileIds.map((tileId) => [villageTroopsCacheKey, tileId]),
      ...affectedVillageIds.flatMap((villageId) => [
        [eventsCacheKey, 'gatherersHutGatheringTrip', villageId],
        [gatherersHutExpeditionsCacheKey, villageId],
      ]),
    ];
  },
  resourceTransfer: ({
    affectedVillageIds,
    resources,
    onArrival,
    villageId,
    targetVillageId,
  }) => {
    const isDelivery =
      onArrival !== 'disband' &&
      onArrival !== 'returnWithCargo' &&
      villageId !== targetVillageId &&
      Object.values(resources).some((amount) => amount > 0);
    return [
      [currentVillageCacheKey],
      ...(isDelivery ? [[reportListingsCacheKey]] : []),
      ...affectedVillageIds.flatMap((villageId) => [
        [eventsCacheKey, 'resourceTransfer', villageId],
      ]),
    ];
  },
  tradeRoute: ({ affectedVillageIds }) => {
    return [
      [currentVillageCacheKey],
      ...affectedVillageIds.flatMap((villageId) => [
        [eventsCacheKey, 'resourceTransfer', villageId],
        [tradeRoutesCacheKey, villageId],
        [eventsCacheKey, 'tradeRoute', villageId],
      ]),
    ];
  },
};
