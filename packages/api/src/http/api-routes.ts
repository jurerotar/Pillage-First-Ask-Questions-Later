import { match } from 'path-to-regexp';
import {
  getBookmarks,
  updateBookmark,
} from './controllers/bookmark-controllers';
import {
  getVillageCelebration,
  startVillageCelebration,
} from './controllers/celebration-controllers';
import { simulateCombat } from './controllers/combat-simulator-controllers';
import {
  adjustCulturePoints,
  adjustVillageLoyalty,
  getDeveloperSettings,
  incrementHeroAdventurePoints,
  killHero,
  levelUpHero,
  spawnHeroItem,
  updateDeveloperSettings,
  updateVillageResources,
} from './controllers/developer-tools-controllers';
import { getTileEffects } from './controllers/effect-controllers';
import {
  cancelConstructionEvent,
  cancelDemolitionEvent,
  cancelUnitImprovementEvent,
  createNewEvents,
  getVillageEvents,
  getVillageEventsByType,
} from './controllers/event-controllers';
import {
  addTileToFarmList,
  cloneFarmList,
  createFarmList,
  deleteFarmList,
  getFarmList,
  getFarmLists,
  getMeFarmLists,
  removeTileFromAllPlayerFarmLists,
  removeTileFromFarmList,
  updateFarmList,
} from './controllers/farm-list-controllers';
import { getFilters, updateFilters } from './controllers/filter-controllers';
import {
  buyHeroAuctionListing,
  getHeroAuctionBuyListings,
  getHeroAuctionHistory,
  getHeroAuctionSellListings,
  sellHeroAuctionItem,
} from './controllers/hero-auction-controllers';
import {
  changeHeroAttributes,
  changeHeroResourceToProduce,
  equipHeroItem,
  getHero,
  getHeroAdventures,
  getHeroInventory,
  getHeroLoadout,
  startHeroAdventure,
  unequipHeroItem,
  useHeroItem,
} from './controllers/hero-controllers';
import { getTileLoyalty } from './controllers/loyalty-controllers';
import {
  addMapMarker,
  getMapMarkers,
  getTileOasisBonuses,
  getTiles,
  getTileTroops,
  removeMapMarker,
} from './controllers/map-controllers';
import {
  getMapFilters,
  updateMapFilter,
} from './controllers/map-filters-controllers';
import {
  createTradeRoute,
  deleteTradeRoute,
  listTradeRoutes,
  setTradeRoutePaused,
  transferResources,
  updateTradeRoute,
} from './controllers/marketplace-controllers';
import { getOasesWithAnimals } from './controllers/oasis-animal-finder-controllers';
import { getTilesWithBonuses } from './controllers/oasis-bonus-finder-controllers';
import { abandonOasis, occupyOasis } from './controllers/oasis-controllers';
import {
  getMe,
  getPlayerBySlug,
  getPlayerVillageListing,
  getPlayerVillagesWithPopulation,
  getSentReinforcementsByTile,
  getStationedTroopsByTile,
  getVillageUnitCount,
  getWoundedTroopsByVillage,
  relocateReinforcements,
  relocateSentReinforcements,
  renameVillage,
  returnReinforcements,
  returnSentReinforcements,
} from './controllers/player-controllers';
import {
  getNotificationPreferences,
  getPreferences,
  updateNotificationPreference,
  updatePreference,
} from './controllers/preferences-controllers';
import {
  collectQuest,
  getCollectableQuestCount,
  getQuests,
} from './controllers/quest-controllers';
import {
  deleteReports,
  getReport,
  getReports,
  getTileReports,
  getUnreadReportCount,
  updateReports,
} from './controllers/report-controllers';
import {
  getReportGenerationSettings,
  updateReportGenerationSettings,
} from './controllers/report-generation-controllers';
import { getReputations } from './controllers/reputation-controllers';
import {
  cancelScheduledBuildingUpgrade,
  getScheduledBuildingUpgrades,
  reorderScheduledBuildingUpgrades,
  scheduleBuildingUpgrade,
} from './controllers/scheduled-building-upgrades-controllers';
import {
  getSerializedServerDatabase,
  getServer,
} from './controllers/server-controllers';
import {
  getGameWorldOverview,
  getPlayerRankings,
  getVillageRankings,
} from './controllers/statistics-controllers';
import { getVillageStorage } from './controllers/storage-controllers';
import { getTrapperCageStats } from './controllers/trapper-controllers';
import {
  cancelTroopMovement,
  getTileTroopMovements,
  getVillageTroopMovementStats,
  getVillageTroopMovements,
  validateTroopMovement,
} from './controllers/troop-movement-controllers';
import { getUnitImprovements } from './controllers/unit-improvement-controllers';
import { getResearchedUnits } from './controllers/unit-research-controllers';
import {
  getGatherersHutExpeditions,
  getOccupiableOasisInRange,
  getVillageBySlug,
  getVillageCulturePoints,
  rearrangeBuildingFields,
} from './controllers/village-controllers';
import { getArtifactsAroundVillage } from './controllers/world-items-controllers';
import { createRoute, type Route } from './route';

export const apiRoutes = [
  // Server
  createRoute(getServer),
  createRoute(getSerializedServerDatabase),

  // Developer Tools
  createRoute(getDeveloperSettings),
  createRoute(updateDeveloperSettings),
  createRoute(updateVillageResources),
  createRoute(adjustCulturePoints),
  createRoute(spawnHeroItem),
  createRoute(levelUpHero),
  createRoute(incrementHeroAdventurePoints),
  createRoute(killHero),
  createRoute(adjustVillageLoyalty),

  // Auctions
  createRoute(getHeroAuctionBuyListings),
  createRoute(buyHeroAuctionListing),
  createRoute(getHeroAuctionSellListings),
  createRoute(sellHeroAuctionItem),
  createRoute(getHeroAuctionHistory),

  // Hero
  createRoute(getHero),
  createRoute(getHeroLoadout),
  createRoute(getHeroInventory),
  createRoute(getHeroAdventures),
  createRoute(startHeroAdventure),
  createRoute(useHeroItem),
  createRoute(equipHeroItem),
  createRoute(unequipHeroItem),
  createRoute(changeHeroAttributes),
  createRoute(changeHeroResourceToProduce),

  // Unit Improvements
  createRoute(getUnitImprovements),

  // Quests
  createRoute(getQuests),
  createRoute(getCollectableQuestCount),
  createRoute(collectQuest),

  // Map
  createRoute(getTiles),
  createRoute(getTileTroops),
  createRoute(getTileOasisBonuses),
  createRoute(getMapMarkers),
  createRoute(addMapMarker),
  createRoute(removeMapMarker),

  // Farm List
  createRoute(getFarmLists),
  createRoute(getMeFarmLists),
  createRoute(createFarmList),
  createRoute(getFarmList),
  createRoute(updateFarmList),
  createRoute(deleteFarmList),
  createRoute(addTileToFarmList),
  createRoute(cloneFarmList),
  createRoute(removeTileFromFarmList),
  createRoute(removeTileFromAllPlayerFarmLists),

  // Preferences
  createRoute(getPreferences),
  createRoute(updatePreference),
  createRoute(getNotificationPreferences),
  createRoute(updateNotificationPreference),

  // Events
  createRoute(createNewEvents),
  createRoute(cancelConstructionEvent),
  createRoute(cancelUnitImprovementEvent),
  createRoute(cancelDemolitionEvent),

  // Players
  createRoute(getMe),
  createRoute(getPlayerBySlug),
  createRoute(getPlayerVillageListing),
  createRoute(getPlayerVillagesWithPopulation),

  // Villages
  createRoute(getVillageBySlug),
  createRoute(getVillageCulturePoints),
  createRoute(getVillageCelebration),
  createRoute(startVillageCelebration),
  createRoute(getVillageStorage),
  createRoute(getGatherersHutExpeditions),
  createRoute(getStationedTroopsByTile),
  createRoute(getVillageUnitCount),
  createRoute(getWoundedTroopsByVillage),
  createRoute(getSentReinforcementsByTile),
  createRoute(getTileEffects),
  createRoute(getVillageEvents),
  createRoute(getVillageEventsByType),
  createRoute(renameVillage),
  createRoute(relocateReinforcements),
  createRoute(returnReinforcements),
  createRoute(relocateSentReinforcements),
  createRoute(returnSentReinforcements),
  createRoute(occupyOasis),
  createRoute(abandonOasis),
  createRoute(getOccupiableOasisInRange),
  createRoute(rearrangeBuildingFields),
  createRoute(getScheduledBuildingUpgrades),
  createRoute(scheduleBuildingUpgrade),
  createRoute(reorderScheduledBuildingUpgrades),
  createRoute(cancelScheduledBuildingUpgrade),
  createRoute(getResearchedUnits),
  createRoute(transferResources),
  createRoute(createTradeRoute),
  createRoute(updateTradeRoute),
  createRoute(listTradeRoutes),
  createRoute(setTradeRoutePaused),
  createRoute(deleteTradeRoute),

  // Map Filters
  createRoute(getMapFilters),
  createRoute(updateMapFilter),

  // World Items
  createRoute(getArtifactsAroundVillage),

  // Bookmarks
  createRoute(getBookmarks),
  createRoute(updateBookmark),

  // Filters
  createRoute(getFilters),
  createRoute(updateFilters),

  // Reports
  createRoute(getReportGenerationSettings),
  createRoute(updateReportGenerationSettings),
  createRoute(getReports),
  createRoute(getTileReports),
  createRoute(getUnreadReportCount),
  createRoute(getReport),
  createRoute(updateReports),
  createRoute(deleteReports),

  // Bonus Finder
  createRoute(getTilesWithBonuses),

  // Combat Simulator
  createRoute(simulateCombat),

  // Animal Finder
  createRoute(getOasesWithAnimals),

  // Statistics
  createRoute(getPlayerRankings),
  createRoute(getVillageRankings),
  createRoute(getGameWorldOverview),

  // Reputations
  createRoute(getReputations),

  // Loyalty
  createRoute(getTileLoyalty),

  // Troop Movements
  createRoute(getTileTroopMovements),
  createRoute(getVillageTroopMovements),
  createRoute(getVillageTroopMovementStats),
  createRoute(validateTroopMovement),
  createRoute(cancelTroopMovement),

  // Trapper
  createRoute(getTrapperCageStats),
] as const;

type CompiledRoute = Route & { matcher: ReturnType<typeof match> };

export const compiledApiRoutes: CompiledRoute[] = apiRoutes.map((route) => ({
  ...route,
  matcher: match(route.path, { decode: false }),
}));
