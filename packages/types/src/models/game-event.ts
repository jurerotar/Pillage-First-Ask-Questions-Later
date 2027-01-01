import { z } from 'zod';
import { type Building, buildingIdSchema } from './building';
import type { BuildingField } from './building-field';
import type { TroopTrainingDurationEffectId } from './effect';
import type { ResourceBundle, Resources } from './resource';
import type { Tile } from './tile';
import type { TroopAmounts } from './troop';
import type { Unit } from './unit';
import type { Village } from './village';

type BaseGameEvent = {
  id: number;
  type: GameEventType;
  startsAt: number;
  duration: number;
  resolvesAt: number;
  villageId: Village['id'] | null;
};

type VillageGameEvent = Omit<BaseGameEvent, 'villageId'> & {
  villageId: Village['id'];
};

type BaseBuildingEvent = {
  buildingFieldId: BuildingField['id'];
  buildingId: Building['id'];
  level: number;
  previousLevel: number;
};

type BuildingLevelChangeEvent = BaseBuildingEvent;
type BuildingDestructionEvent = BaseBuildingEvent;

type UnitResearchEvent = {
  unitId: Unit['id'];
};

type UnitImprovementEvent = {
  unitId: Unit['id'];
  level: number;
};

type AnimalCageProductionEvent = {
  batchId: string;
  amount: number;
};

type TrapperCageProductionEvent = {
  batchId: string;
  amount: number;
};

type HuntersLodgeHuntEvent = {
  huntingPartyLevel: number;
};

type GatherersHutGatheringTripEvent = {
  troops: TroopAmounts;
};

type BaseUnitTrainingEvent = {
  batchId: string;
  amount: number;
  unitId: Unit['id'];
  durationEffectId: TroopTrainingDurationEffectId;
  buildingId: Building['id'];
};

type BaseTroopMovementEvent = {
  // Set by abandonment to skip the mission and send troops home on arrival.
  onArrival?: 'return';
  troops: TroopAmounts;
  originTileId: Tile['id'];
  targetTileId: Tile['id'];
  catapultTargets?: CatapultTarget[];
};

type BaseMerchantRouteEvent = {
  originTileId: Tile['id'];
  targetTileId: Tile['id'];
  targetVillageId: Village['id'];
  resources: Resources;
};

type BaseMerchantMovementEvent = BaseMerchantRouteEvent & {
  // Abandonment override for this leg only. Omit for normal transfers.
  onArrival?: 'returnWithCargo' | 'deliverAndDisband' | 'disband';
  merchantAmount: number;
  repeatRemaining: number;
  repeatResources: Resources;
};

type TradeRouteEvent = {
  tradeRouteId: number;
};

export type TroopMovementEventType = Extract<
  GameEventType,
  | 'troopMovementReinforcements'
  | 'troopMovementRelocation'
  | 'troopMovementReturn'
  | 'troopMovementFindNewVillage'
  | 'troopMovementAttack'
  | 'troopMovementRaid'
  | 'troopMovementAnimalCapture'
  | 'troopMovementScouting'
  | 'troopMovementOasisOccupation'
  | 'troopMovementAdventure'
>;

export const scoutingTargetSchema = z.enum([
  'resources',
  'defensiveStructures',
]);

export type ScoutingTarget = z.infer<typeof scoutingTargetSchema>;

export const catapultTargetSchema = z.union([
  buildingIdSchema,
  z.literal('random'),
]);

export type CatapultTarget = z.infer<typeof catapultTargetSchema>;

export const catapultTargetsSchema = z.array(catapultTargetSchema).max(2);

export type ReturnTroopMovementEvent = BaseTroopMovementEvent & {
  originalMovementType:
    | TroopMovementEventType
    | 'troopMovementReturnReinforcements';
  loot?: ResourceBundle;
};

export const gameEventTypeSchema = z.enum([
  'buildingConstruction',
  'buildingLevelChange',
  'buildingDestruction',
  'troopTraining',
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
  'unitResearch',
  'unitImprovement',
  'animalCageProduction',
  'trapperCageProduction',
  'huntersLodgeHunt',
  'gatherersHutGatheringTrip',
  'oasisRepopulation',
  'heroRevival',
  'resourceTransfer',
  'tradeRoute',
]);

export const troopMovementTypeSchema = gameEventTypeSchema.extract([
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

export type GameEventType = z.infer<typeof gameEventTypeSchema>;

export type GameEventTypeToEventArgsMap<T extends GameEventType> = {
  buildingConstruction: BaseBuildingEvent & VillageGameEvent;
  buildingLevelChange: BuildingLevelChangeEvent & VillageGameEvent;
  buildingDestruction: BuildingDestructionEvent & VillageGameEvent;
  troopTraining: BaseUnitTrainingEvent & VillageGameEvent;
  unitResearch: UnitResearchEvent & VillageGameEvent;
  unitImprovement: UnitImprovementEvent & VillageGameEvent;
  animalCageProduction: AnimalCageProductionEvent & VillageGameEvent;
  trapperCageProduction: TrapperCageProductionEvent & VillageGameEvent;
  huntersLodgeHunt: HuntersLodgeHuntEvent & VillageGameEvent;
  gatherersHutGatheringTrip: GatherersHutGatheringTripEvent & VillageGameEvent;
  troopMovementReinforcements: BaseTroopMovementEvent & VillageGameEvent;
  troopMovementRelocation: BaseTroopMovementEvent & VillageGameEvent;
  troopMovementReturn: ReturnTroopMovementEvent & VillageGameEvent;
  troopMovementFindNewVillage: BaseTroopMovementEvent & VillageGameEvent;
  troopMovementAttack: BaseTroopMovementEvent & VillageGameEvent;
  troopMovementRaid: BaseTroopMovementEvent & VillageGameEvent;
  troopMovementAnimalCapture: BaseTroopMovementEvent & VillageGameEvent;
  troopMovementScouting: {
    scoutingTarget: ScoutingTarget;
  } & BaseTroopMovementEvent &
    VillageGameEvent;
  troopMovementOasisOccupation: BaseTroopMovementEvent & VillageGameEvent;
  troopMovementAdventure: BaseTroopMovementEvent & VillageGameEvent;
  oasisRepopulation: { villageId: null; oasisTileId: Tile['id'] };
  heroRevival: VillageGameEvent;
  resourceTransfer: BaseMerchantMovementEvent & VillageGameEvent;
  tradeRoute: TradeRouteEvent & VillageGameEvent;
}[T];

export type TroopMovementEvent =
  | GameEvent<'troopMovementReinforcements'>
  | GameEvent<'troopMovementRelocation'>
  | GameEvent<'troopMovementReturn'>
  | GameEvent<'troopMovementFindNewVillage'>
  | GameEvent<'troopMovementAttack'>
  | GameEvent<'troopMovementRaid'>
  | GameEvent<'troopMovementAnimalCapture'>
  | GameEvent<'troopMovementScouting'>
  | GameEvent<'troopMovementOasisOccupation'>
  | GameEvent<'troopMovementAdventure'>;

export type BuildingEvent =
  | GameEvent<'buildingDestruction'>
  | GameEvent<'buildingLevelChange'>
  | GameEvent<'buildingConstruction'>;

type TypedGameEvent<T extends GameEventType> = Omit<
  BaseGameEvent,
  'type' | 'villageId'
> & {
  type: T;
} & GameEventTypeToEventArgsMap<T>;

export type GameEvent<T extends GameEventType | undefined = undefined> =
  T extends GameEventType ? TypedGameEvent<T> : BaseGameEvent;

export type NewGameEvent<T extends GameEventType | undefined = undefined> =
  T extends GameEventType ? Omit<GameEvent<T>, 'id'> : Omit<GameEvent, 'id'>;
