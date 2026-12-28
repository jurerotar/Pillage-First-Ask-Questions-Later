import type {
  GameEvent,
  GameEventType,
  TroopMovementEvent,
  TroopMovementEventType,
} from '@pillage-first/types/models/game-event';

export const isBuildingConstructionEvent = (
  event: GameEvent,
): event is GameEvent<'buildingConstruction'> => {
  return event.type === 'buildingConstruction';
};

export const isBuildingDestructionEvent = (
  event: GameEvent,
): event is GameEvent<'buildingDestruction'> => {
  return event.type === 'buildingDestruction';
};

export const isBuildingLevelChangeEvent = (
  event: GameEvent,
): event is GameEvent<'buildingLevelChange'> => {
  return event.type === 'buildingLevelChange';
};

export const isBuildingDowngradeEvent = (
  event: GameEvent,
): event is GameEvent<'buildingLevelChange'> => {
  return (
    (isBuildingLevelChangeEvent(event) && event.previousLevel > event.level) ||
    isBuildingDestructionEvent(event)
  );
};

const buildingEventTypes = new Set<GameEventType>([
  'buildingConstruction',
  'buildingLevelChange',
  'buildingDestruction',
]);

export const isBuildingEvent = (
  event: GameEvent,
): event is GameEvent<
  'buildingConstruction' | 'buildingLevelChange' | 'buildingDestruction'
> => {
  return buildingEventTypes.has(event.type);
};

const troopMovementEventTypes = new Set<GameEventType>([
  'troopMovementReinforcements',
  'troopMovementRelocation',
  'troopMovementReturn',
  'troopMovementFindNewVillage',
  'troopMovementAttack',
  'troopMovementRaid',
  'troopMovementAnimalCapture',
  'troopMovementScouting',
  'troopMovementOasisOccupation',
  'troopMovementAdventure',
]);

export const isTroopMovementEvent = (
  event: GameEvent,
): event is TroopMovementEvent => {
  return troopMovementEventTypes.has(event.type);
};

export const isReinforcementsTroopMovementEvent = (
  event: GameEvent,
): event is GameEvent<'troopMovementReinforcements'> => {
  return event.type === 'troopMovementReinforcements';
};

export const isRelocationTroopMovementEvent = (
  event: GameEvent,
): event is GameEvent<'troopMovementRelocation'> => {
  return event.type === 'troopMovementRelocation';
};

export const isReturnTroopMovementEvent = (
  event: GameEvent,
): event is GameEvent<'troopMovementReturn'> => {
  return event.type === 'troopMovementReturn';
};

// If event.originalMovementType is undefined, it means that we're dealing with a troop reinforcement return situation.
// Other events fill `originalMovementType` property.
export const isManuallyTriggeredReturnTroopMovementEvent = (
  event: GameEvent,
): event is GameEvent<'troopMovementReturn'> => {
  return (
    isReturnTroopMovementEvent(event) &&
    event.originalMovementType === 'troopMovementReturnReinforcements'
  );
};

export const isFindNewVillageTroopMovementEvent = (
  event: GameEvent,
): event is GameEvent<'troopMovementFindNewVillage'> => {
  return event.type === 'troopMovementFindNewVillage';
};

export const isAttackTroopMovementEvent = (
  event: GameEvent,
): event is GameEvent<'troopMovementAttack'> => {
  return event.type === 'troopMovementAttack';
};

export const isRaidTroopMovementEvent = (
  event: GameEvent,
): event is GameEvent<'troopMovementRaid'> => {
  return event.type === 'troopMovementRaid';
};

export const isOasisOccupationTroopMovementEvent = (
  event: GameEvent,
): event is GameEvent<'troopMovementOasisOccupation'> => {
  return event.type === 'troopMovementOasisOccupation';
};

export const isOffensiveTroopMovementType = (
  type: TroopMovementEventType,
): type is
  | 'troopMovementAttack'
  | 'troopMovementRaid'
  | 'troopMovementAnimalCapture'
  | 'troopMovementScouting'
  | 'troopMovementOasisOccupation' => {
  return (
    type === 'troopMovementAttack' ||
    type === 'troopMovementRaid' ||
    type === 'troopMovementAnimalCapture' ||
    type === 'troopMovementScouting' ||
    type === 'troopMovementOasisOccupation'
  );
};

export const isAdventureTroopMovementEvent = (
  event: GameEvent,
): event is GameEvent<'troopMovementAdventure'> => {
  return event.type === 'troopMovementAdventure';
};

export const isUnitImprovementEvent = (
  event: GameEvent,
): event is GameEvent<'unitImprovement'> => {
  return event.type === 'unitImprovement';
};

export const isUnitResearchEvent = (
  event: GameEvent,
): event is GameEvent<'unitResearch'> => {
  return event.type === 'unitResearch';
};

export const isTroopTrainingEvent = (
  event: GameEvent,
): event is GameEvent<'troopTraining'> => {
  return event.type === 'troopTraining';
};

export const isAnimalCageProductionEvent = (
  event: GameEvent,
): event is GameEvent<'animalCageProduction'> => {
  return event.type === 'animalCageProduction';
};

export const isTrapperCageProductionEvent = (
  event: GameEvent,
): event is GameEvent<'trapperCageProduction'> => {
  return event.type === 'trapperCageProduction';
};

export const isHuntersLodgeHuntEvent = (
  event: GameEvent,
): event is GameEvent<'huntersLodgeHunt'> => {
  return event.type === 'huntersLodgeHunt';
};

export const isGatherersHutGatheringTripEvent = (
  event: GameEvent,
): event is GameEvent<'gatherersHutGatheringTrip'> => {
  return event.type === 'gatherersHutGatheringTrip';
};

export const isHeroRevivalEvent = (
  event: GameEvent,
): event is GameEvent<'heroRevival'> => {
  return event.type === 'heroRevival';
};

export const isResourceTransferEvent = (
  event: GameEvent,
): event is GameEvent<'resourceTransfer'> => {
  return event.type === 'resourceTransfer';
};

export const isTradeRouteEvent = (
  event: GameEvent,
): event is GameEvent<'tradeRoute'> => {
  return event.type === 'tradeRoute';
};
