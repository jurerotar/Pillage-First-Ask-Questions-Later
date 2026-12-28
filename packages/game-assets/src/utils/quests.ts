import type { Building } from '@pillage-first/types/models/building';
import type {
  BuildingQuestRequirement,
  Quest,
  QuestRequirement,
  QuestReward,
} from '@pillage-first/types/models/quest';
import type { NatureUnitId } from '@pillage-first/types/models/unit';

const MAX_RESOURCE_REWARD = 10_000;

const scaleMilestoneResourceReward = (amount: number): number => {
  // Keep early rewards intact, then add 2,250 per tenfold increase.
  const scaledAmount =
    amount <= 1000 ? amount : 1000 + 2250 * Math.log10(amount / 1000);

  return Math.min(MAX_RESOURCE_REWARD, Math.round(scaledAmount));
};

const buildingIdToResourceRewardMap = new Map<Building['id'], number>([
  ['WOODCUTTER', 100],
  ['CLAY_PIT', 150],
  ['IRON_MINE', 120],
  ['WHEAT_FIELD', 80],
  ['MAIN_BUILDING', 150],
  ['WAREHOUSE', 100],
  ['GRANARY', 100],
  ['BARRACKS', 150],
  ['STABLE', 180],
  ['CRANNY', 90],
  ['MARKETPLACE', 110],
  ['SMITHY', 150],
  ['ACADEMY', 140],
  ['HEROS_MANSION', 150],
  ['RALLY_POINT', 120],
  ['SAWMILL', 200],
  ['BRICKYARD', 200],
  ['IRON_FOUNDRY', 200],
  ['GRAIN_MILL', 200],
  ['BAKERY', 200],
  ['GATHERERS_HUT', 120],
  ['HUNTERS_LODGE', 150],
  ['BAKERY', 200],
  ['ROMAN_WALL', 150],
  ['TEUTONIC_WALL', 150],
  ['HUN_WALL', 150],
  ['EGYPTIAN_WALL', 150],
  ['GAUL_WALL', 150],
  ['SPARTAN_WALL', 150],
  ['NATAR_WALL', 150],
  ['NATURE_WALL', 150],
]);

export const getQuestRewards = (questId: Quest['id']): QuestReward[] => {
  if (questId.startsWith('celebrationCount-')) {
    const count = Number(questId.split('-')[1]);
    return [
      {
        type: 'culture-points',
        amount:
          200 + [1, 3, 5, 10, 15, 20, 30, 50, 75, 100].indexOf(count) * 100,
      },
    ];
  }

  if (questId.startsWith('queuedTroopCountById')) {
    const cnt = questId.split('-').at(2)!;
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'resources',
        amount: scaleMilestoneResourceReward(count * 100),
      },
    ];
  }

  if (questId.startsWith('queuedTroopCount')) {
    const cnt = questId.split('-').at(1)!;
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'resources',
        amount: scaleMilestoneResourceReward(count * 10),
      },
    ];
  }

  if (questId.startsWith('adventureCount')) {
    const cnt = questId.split('-').at(1)!;
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'hero-exp',
        amount: count * 10,
      },
    ];
  }

  if (questId.startsWith('killCount')) {
    const cnt = questId.split('-').at(1)!;
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'resources',
        amount: scaleMilestoneResourceReward(count * 10),
      },
    ];
  }

  if (questId.startsWith('unitKillCount')) {
    const cnt = questId.split('-').at(2)!;
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'resources',
        amount: scaleMilestoneResourceReward(count * 100),
      },
    ];
  }

  if (questId.startsWith('captureAnimalCountById')) {
    const cnt = questId.split('-').at(2)!;
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'hero-exp',
        amount: count * 10,
      },
    ];
  }

  if (questId.startsWith('captureAnimalKindCount')) {
    const cnt = questId.split('-').at(1)!;
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'hero-exp',
        amount: count * 10,
      },
    ];
  }

  if (questId.startsWith('gatheredResourceCount')) {
    const cnt = questId.split('-').at(1)!;
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'hero-exp',
        amount: Math.max(1, Math.floor(count / 100)),
      },
    ];
  }

  const [matcher, buildingId, lvl] = questId.split('-') as [
    BuildingQuestRequirement['matcher'],
    Building['id'],
    string,
  ];
  const level = Number.parseInt(lvl, 10);

  const base = buildingIdToResourceRewardMap.get(buildingId);

  if (!base) {
    throw new Error(
      `Base resource reward amount is missing for building "${buildingId}" quests.`,
    );
  }

  const effectiveLevel = level - 1;

  const oneOfMatcherAmount = Math.round(base * effectiveLevel) + base / 2;
  const everyMatcherAmount =
    Math.round(base * effectiveLevel ** 1.3) + base / 2;

  const amount = matcher === 'oneOf' ? oneOfMatcherAmount : everyMatcherAmount;

  return [
    {
      type: 'resources',
      amount: Math.min(MAX_RESOURCE_REWARD, amount),
    },
  ];
};

export const getQuestRequirements = (
  questId: Quest['id'],
): QuestRequirement[] => {
  if (questId.startsWith('celebrationCount-')) {
    return [
      { type: 'celebration-count', count: Number(questId.split('-')[1]) },
    ];
  }
  if (questId.startsWith('queuedTroopCountById')) {
    const cnt = questId.split('-').at(2)!;
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'queued-troop-count-by-id',
        count,
      },
    ];
  }

  if (questId.startsWith('queuedTroopCount')) {
    const cnt = questId.split('-').at(1)!;
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'queued-troop-count',
        count,
      },
    ];
  }

  if (questId.startsWith('adventureCount')) {
    const cnt = questId.split('-').at(1)!;
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'adventure-count',
        count,
      },
    ];
  }

  if (questId.startsWith('killCount')) {
    const cnt = questId.split('-').at(1)!;
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'kill-count',
        count,
      },
    ];
  }

  if (questId.startsWith('unitKillCount')) {
    const cnt = questId.split('-').at(2)!;
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'unit-kill-count',
        count,
      },
    ];
  }

  if (questId.startsWith('captureAnimalCountById')) {
    const [, unitId, cnt] = questId.split('-') as [
      'captureAnimalCountById',
      NatureUnitId,
      string,
    ];
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'capture-animal-count-by-id',
        unitId,
        count,
      },
    ];
  }

  if (questId.startsWith('captureAnimalKindCount')) {
    const cnt = questId.split('-').at(1)!;
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'capture-animal-kind-count',
        count,
      },
    ];
  }

  if (questId.startsWith('gatheredResourceCount')) {
    const cnt = questId.split('-').at(1)!;
    const count = Number.parseInt(cnt, 10);

    return [
      {
        type: 'gathered-resource-count',
        count,
      },
    ];
  }

  const [matcher, buildingId, lvl] = questId.split('-') as [
    BuildingQuestRequirement['matcher'],
    Building['id'],
    string,
  ];
  const level = Number.parseInt(lvl, 10);

  return [
    {
      type: 'building',
      buildingId,
      level,
      matcher,
    },
  ];
};
