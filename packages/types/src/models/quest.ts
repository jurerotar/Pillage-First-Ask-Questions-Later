import { z } from 'zod';
import {
  type BuildingLevelBuildingRequirement,
  buildingIdSchema,
} from './building';
import { type NatureUnitId, natureUnitIdSchema, unitIdSchema } from './unit';

type Reward<T extends string> = { type: T; amount: number };

export type ResourceQuestReward = Reward<'resources'>;

export type HeroExperienceQuestReward = Reward<'hero-exp'>;

export type HeroItemQuestReward = Reward<'hero-item'>;

export type CulturePointsQuestReward = Reward<'culture-points'>;

export type QuestReward =
  | CulturePointsQuestReward
  | ResourceQuestReward
  | HeroExperienceQuestReward
  | HeroItemQuestReward;

export type BuildingQuestRequirement = Pick<
  BuildingLevelBuildingRequirement,
  'type' | 'buildingId' | 'level'
> & {
  matcher: z.infer<typeof matcherSchema>;
};

type CountRequirement<T extends string> = { type: T; count: number };

export type AdventureCountQuestRequirement =
  CountRequirement<'adventure-count'>;

export type QueuedTroopCountQuestRequirement =
  CountRequirement<'queued-troop-count'>;

export type QueuedTroopCountByIdQuestRequirement =
  CountRequirement<'queued-troop-count-by-id'>;

export type KillCountQuestRequirement = CountRequirement<'kill-count'>;

export type UnitKillCountQuestRequirement = CountRequirement<'unit-kill-count'>;

export type CaptureAnimalCountByIdQuestRequirement =
  CountRequirement<'capture-animal-count-by-id'> & {
    unitId: NatureUnitId;
  };

export type CaptureAnimalKindCountQuestRequirement =
  CountRequirement<'capture-animal-kind-count'>;

export type GatheredResourceCountQuestRequirement =
  CountRequirement<'gathered-resource-count'>;

export type QuestRequirement =
  | CountRequirement<'celebration-count'>
  | BuildingQuestRequirement
  | AdventureCountQuestRequirement
  | KillCountQuestRequirement
  | UnitKillCountQuestRequirement
  | CaptureAnimalCountByIdQuestRequirement
  | CaptureAnimalKindCountQuestRequirement
  | GatheredResourceCountQuestRequirement
  | QueuedTroopCountQuestRequirement
  | QueuedTroopCountByIdQuestRequirement;

const matcherSchema = z.enum(['oneOf', 'every']);

const villageQuestIdSchema = z.templateLiteral([
  matcherSchema,
  '-',
  buildingIdSchema,
  '-',
  z.number(),
]);

const globalQuestIdSchema = z.union([
  z.templateLiteral(['celebrationCount-', z.number()]),
  z.templateLiteral(['adventureCount-', z.number()]),
  z.templateLiteral(['queuedTroopCount-', z.number()]),
  z.templateLiteral(['queuedTroopCountById-', unitIdSchema, '-', z.number()]),
  z.templateLiteral(['killCount-', z.number()]),
  z.templateLiteral(['unitKillCount-', unitIdSchema, '-', z.number()]),
  z.templateLiteral([
    'captureAnimalCountById-',
    natureUnitIdSchema,
    '-',
    z.number(),
  ]),
  z.templateLiteral(['captureAnimalKindCount-', z.number()]),
  z.templateLiteral(['gatheredResourceCount-', z.number()]),
]);

export const questIdSchema = z.union([
  villageQuestIdSchema,
  globalQuestIdSchema,
]);

export type QuestId = z.infer<typeof questIdSchema>;

export const baseQuestSchema = z.strictObject({
  id: z.string(),
  scope: z.enum(['village', 'global']),
  collectedAt: z.number().nullable(),
  completedAt: z.number().nullable(),
  progress: z
    .number()
    .int()
    .nonnegative()
    .describe('Current level or count toward the quest milestone.'),
});

const villageQuestsSchema = z.strictObject({
  ...baseQuestSchema.shape,
  id: villageQuestIdSchema,
  scope: z.literal('village'),
  villageId: z.number(),
});

export type VillageQuest = z.infer<typeof villageQuestsSchema>;

const globalQuestsSchema = z.strictObject({
  ...baseQuestSchema.shape,
  id: globalQuestIdSchema,
  scope: z.literal('global'),
});

export type GlobalQuest = z.infer<typeof globalQuestsSchema>;

export const questSchema = z.discriminatedUnion('scope', [
  villageQuestsSchema,
  globalQuestsSchema,
]);

export type Quest = z.infer<typeof questSchema>;
