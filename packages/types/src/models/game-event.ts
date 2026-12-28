import { z } from 'zod';
import type { CreateEventDto } from '../dtos/event';
import { buildingIdSchema } from './building';

type BaseGameEvent = z.infer<typeof baseGameEventSchema>;

export type EventReference = {
  eventId: GameEvent['id'];
};

export const troopMovementTypeSchema = z.enum([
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
export type TroopMovementEventType = z.infer<typeof troopMovementTypeSchema>;

export const returnMovementTypeSchema = troopMovementTypeSchema.or(
  z.literal('troopMovementReturnReinforcements'),
);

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

export const gameEventTypeSchema = z.enum([
  'buildingConstruction',
  'buildingLevelChange',
  'buildingDestruction',
  'troopTraining',
  ...troopMovementTypeSchema.options,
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

export const baseGameEventSchema = z.strictObject({
  id: z.number(),
  type: gameEventTypeSchema,
  startsAt: z.number(),
  duration: z.number(),
  resolvesAt: z.number(),
  villageId: z.number().nullable(),
});

export type GameEventType = z.infer<typeof gameEventTypeSchema>;

// A single request variant can represent several movement types. Index each
// discriminator separately and let the stored event supply required timing.
type EventPayloads = {
  [Event in CreateEventDto as Event['type']]: Omit<
    Event,
    'type' | 'startsAt' | 'duration'
  >;
};

export type ReturnTroopMovementEvent = Omit<
  EventPayloads['troopMovementReturn'],
  'villageId'
>;

export type GameEventTypeToEventArgsMap<T extends GameEventType> =
  T extends 'oasisRepopulation'
    ? EventPayloads[T]
    : EventPayloads[T] & BaseGameEvent;

export type TroopMovementEvent = GameEvent<TroopMovementEventType>;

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

export const reinforcementActionSchema = z.enum([
  'reinforcement',
  'relocation',
]);
