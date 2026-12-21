import type {
  GameEvent,
  GameEventType,
} from '@pillage-first/types/models/game-event';
import { villageMock } from './village-mock';

export const createGameEventMock = <T extends GameEventType>(
  type: T,
  overrides: Partial<GameEvent<T>> = {},
): GameEvent<T> => {
  const startsAt = overrides.startsAt ?? Date.now();
  const duration = overrides.duration ?? 0;

  const base: GameEvent = {
    id: Math.floor(Math.random() * 100_000),
    type,
    startsAt,
    duration,
    resolvesAt: startsAt + duration,
    villageId: villageMock.id,
  };

  return {
    ...base,
    ...overrides,
  } as GameEvent<T>;
};

export const createBuildingConstructionEventMock = (
  overrides: Partial<GameEvent<'buildingConstruction'>> = {},
): GameEvent<'buildingConstruction'> => {
  return createGameEventMock('buildingConstruction', {
    buildingId: 'MAIN_BUILDING',
    buildingFieldId: 19,
    level: 1,
    previousLevel: 0,
    ...overrides,
  });
};

export const createBuildingDestructionEventMock = (
  overrides: Partial<GameEvent<'buildingDestruction'>> = {},
): GameEvent<'buildingDestruction'> => {
  return createGameEventMock('buildingDestruction', {
    buildingId: 'MAIN_BUILDING',
    buildingFieldId: 19,
    previousLevel: 1,
    level: 0,
    ...overrides,
  });
};

export const createTroopMovementAdventureEventMock = (
  overrides: Partial<GameEvent<'troopMovementAdventure'>> = {},
): GameEvent<'troopMovementAdventure'> => {
  return createGameEventMock('troopMovementAdventure', {
    originTileId: 1,
    targetTileId: 1,
    troops: { HERO: 1 },
    ...overrides,
  });
};

export const createTroopMovementOasisOccupationEventMock = (
  overrides: Partial<GameEvent<'troopMovementOasisOccupation'>> = {},
): GameEvent<'troopMovementOasisOccupation'> => {
  return createGameEventMock('troopMovementOasisOccupation', {
    originTileId: 1,
    targetTileId: 2,
    troops: { HERO: 1 },
    ...overrides,
  });
};

export const createTroopMovementReturnEventMock = (
  overrides: Partial<GameEvent<'troopMovementReturn'>> = {},
): GameEvent<'troopMovementReturn'> => {
  return createGameEventMock('troopMovementReturn', {
    originTileId: 2,
    targetTileId: 1,
    originalMovementType: 'troopMovementRaid',
    troops: { LEGIONNAIRE: 1 },
    ...overrides,
  });
};

export const createTroopMovementRelocationEventMock = (
  overrides: Partial<GameEvent<'troopMovementRelocation'>> = {},
): GameEvent<'troopMovementRelocation'> => {
  return createGameEventMock('troopMovementRelocation', {
    originTileId: 1,
    targetTileId: 1,
    troops: { HERO: 1 },
    ...overrides,
  });
};

export const createTroopMovementFindNewVillageEventMock = (
  overrides: Partial<GameEvent<'troopMovementFindNewVillage'>> = {},
): GameEvent<'troopMovementFindNewVillage'> => {
  return createGameEventMock('troopMovementFindNewVillage', {
    villageId: 1,
    originTileId: 1,
    targetTileId: 2,
    troops: { GAUL_SETTLER: 3 },
    ...overrides,
  });
};

export const createTroopMovementAttackEventMock = (
  overrides: Partial<GameEvent<'troopMovementAttack'>> = {},
): GameEvent<'troopMovementAttack'> => {
  return createGameEventMock('troopMovementAttack', {
    originTileId: 1,
    targetTileId: 1,
    troops: { LEGIONNAIRE: 10 },
    ...overrides,
  });
};

export const createTroopMovementRaidEventMock = (
  overrides: Partial<GameEvent<'troopMovementRaid'>> = {},
): GameEvent<'troopMovementRaid'> => {
  return createGameEventMock('troopMovementRaid', {
    originTileId: 1,
    targetTileId: 1,
    troops: { LEGIONNAIRE: 10 },
    ...overrides,
  });
};

export const createResourceTransferEventMock = (
  overrides: Partial<GameEvent<'resourceTransfer'>> = {},
): GameEvent<'resourceTransfer'> => {
  return createGameEventMock('resourceTransfer', {
    originTileId: 1,
    targetTileId: 2,
    targetVillageId: 2,
    resources: {
      wood: 100,
      clay: 50,
      iron: 25,
      wheat: 10,
    },
    merchantAmount: 1,
    repeatRemaining: 0,
    repeatResources: {
      wood: 100,
      clay: 50,
      iron: 25,
      wheat: 10,
    },
    ...overrides,
  });
};

export const createTradeRouteEventMock = (
  overrides: Partial<GameEvent<'tradeRoute'>> = {},
): GameEvent<'tradeRoute'> => {
  return createGameEventMock('tradeRoute', {
    tradeRouteId: 1,
    ...overrides,
  });
};

export const createHeroRevivalEventMock = (
  overrides: Partial<GameEvent<'heroRevival'>> = {},
): GameEvent<'heroRevival'> => {
  return createGameEventMock('heroRevival', {
    ...overrides,
  });
};

export const createUnitImprovementEventMock = (
  overrides: Partial<GameEvent<'unitImprovement'>> = {},
): GameEvent<'unitImprovement'> => {
  return createGameEventMock('unitImprovement', {
    unitId: 'LEGIONNAIRE',
    level: 1,
    ...overrides,
  });
};

export const createUnitResearchEventMock = (
  overrides: Partial<GameEvent<'unitResearch'>> = {},
): GameEvent<'unitResearch'> => {
  return createGameEventMock('unitResearch', {
    unitId: 'LEGIONNAIRE',
    ...overrides,
  });
};

export const createTroopTrainingEventMock = (
  overrides: Partial<GameEvent<'troopTraining'>> = {},
): GameEvent<'troopTraining'> => {
  return createGameEventMock('troopTraining', {
    unitId: 'LEGIONNAIRE',
    amount: 1,
    buildingId: 'BARRACKS',
    batchId: globalThis.crypto.randomUUID(),
    durationEffectId: 'barracksTrainingDuration',
    ...overrides,
  });
};

export const createTrapperCageProductionEventMock = (
  overrides: Partial<GameEvent<'trapperCageProduction'>> = {},
): GameEvent<'trapperCageProduction'> => {
  return createGameEventMock('trapperCageProduction', {
    batchId: globalThis.crypto.randomUUID(),
    amount: 1,
    ...overrides,
  });
};

export const createAnimalCageProductionEventMock = (
  overrides: Partial<GameEvent<'animalCageProduction'>> = {},
): GameEvent<'animalCageProduction'> => {
  return createGameEventMock('animalCageProduction', {
    batchId: globalThis.crypto.randomUUID(),
    amount: 1,
    ...overrides,
  });
};

export const createHuntersLodgeHuntEventMock = (
  overrides: Partial<GameEvent<'huntersLodgeHunt'>> = {},
): GameEvent<'huntersLodgeHunt'> => {
  return createGameEventMock('huntersLodgeHunt', {
    huntingPartyLevel: 1,
    ...overrides,
  });
};

export const createGatherersHutGatheringTripEventMock = (
  overrides: Partial<GameEvent<'gatherersHutGatheringTrip'>> = {},
): GameEvent<'gatherersHutGatheringTrip'> => {
  return createGameEventMock('gatherersHutGatheringTrip', {
    villageId: 1,
    troops: { PHALANX: 1 },
    ...overrides,
  });
};

export const createTroopMovementReinforcementsEventMock = (
  overrides: Partial<GameEvent<'troopMovementReinforcements'>> = {},
): GameEvent<'troopMovementReinforcements'> => {
  return createGameEventMock('troopMovementReinforcements', {
    originTileId: 1,
    targetTileId: 1,
    troops: { LEGIONNAIRE: 1 },
    ...overrides,
  });
};

export const createBuildingLevelChangeEventMock = (
  overrides: Partial<GameEvent<'buildingLevelChange'>> = {},
): GameEvent<'buildingLevelChange'> => {
  return createGameEventMock('buildingLevelChange', {
    buildingId: 'MAIN_BUILDING',
    buildingFieldId: 19,
    level: 1,
    previousLevel: 0,
    ...overrides,
  });
};
