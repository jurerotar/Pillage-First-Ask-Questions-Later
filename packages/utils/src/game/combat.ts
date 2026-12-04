import {
  buildings,
  wallDefenceByTribe,
} from '@pillage-first/game-assets/buildings';
import type {
  BattleStatistics,
  BattleUnit,
} from '@pillage-first/types/models/battle';
import type { BuildingId } from '@pillage-first/types/models/building';
import type { ResourceBundle } from '@pillage-first/types/models/resource';
import type { Tribe } from '@pillage-first/types/models/tribe';
import type { Unit } from '@pillage-first/types/models/unit';

const resourceTargetIds = [
  'WOODCUTTER',
  'CLAY_PIT',
  'IRON_MINE',
  'WHEAT_FIELD',
  'BRICKYARD',
  'IRON_FOUNDRY',
  'SAWMILL',
  'GRAIN_MILL',
  'BAKERY',
] as const satisfies readonly BuildingId[];

export const getCatapultTargetBuildingIds = (
  rallyPointLevel: number,
  targetTribe: Tribe | undefined,
): BuildingId[] => {
  if (rallyPointLevel < 5) {
    return [];
  }

  if (rallyPointLevel < 10) {
    return [...resourceTargetIds];
  }

  const targetIds: BuildingId[] = [];

  for (const { id, buildingRequirements } of buildings) {
    if (id === 'CRANNY' || id === 'TRAPPER') {
      continue;
    }

    let availableForTribe = true;

    for (const requirement of buildingRequirements) {
      if (requirement.type !== 'tribe') {
        continue;
      }

      availableForTribe = requirement.tribe === targetTribe;
      if (availableForTribe) {
        break;
      }
    }

    if (availableForTribe) {
      targetIds.push(id);
    }
  }

  return targetIds;
};

export const getCatapultTargetCount = (
  rallyPointLevel: number,
  selectedCatapultCount: number,
): 1 | 2 => {
  return rallyPointLevel >= 20 && selectedCatapultCount >= 20 ? 2 : 1;
};

// Building defence contributes equally against infantry and cavalry.
export const getBuildingDefence = (
  tribe: Tribe,
  effectiveWallLevel: number,
  residenceLevel: number,
) => {
  const { flatDefencePerLevel, bonusPerLevel, bonusGrowth } =
    wallDefenceByTribe[tribe];
  const multiplier =
    bonusGrowth === 'linear'
      ? 1 + bonusPerLevel * effectiveWallLevel
      : (1 + bonusPerLevel) ** effectiveWallLevel;

  return {
    flatDefence:
      flatDefencePerLevel * effectiveWallLevel + 2 * residenceLevel ** 2,
    wallMultiplier: Math.round((multiplier + Number.EPSILON) * 100) / 100,
  };
};

export const canAttackerSeeDefendingTroops = (
  attackingUnits: readonly BattleUnit[],
  defendingUnits: readonly BattleUnit[],
): boolean => {
  let hasAttackingTroops = false;
  let allTrapped = true;

  for (const { amountBefore, amountImprisoned } of attackingUnits) {
    hasAttackingTroops ||= amountBefore > 0;

    if (amountBefore !== amountImprisoned) {
      allTrapped = false;
      break;
    }
  }

  if (hasAttackingTroops && allTrapped) {
    return false;
  }

  if (attackingUnits.some(({ amountAfter }) => amountAfter > 0)) {
    return true;
  }

  let defendingCount = 0;
  let defendingDeaths = 0;

  for (const unit of defendingUnits) {
    defendingCount += unit.amountBefore;
    defendingDeaths += calculateBattleUnitLosses(unit).dead;
  }

  return defendingCount > 0 && defendingDeaths * 4 >= defendingCount;
};

export const calculateBattleUnitCasualties = ({
  amountBefore,
  amountAfter,
  amountImprisoned,
  amountConsumed,
}: Pick<
  BattleUnit,
  'amountBefore' | 'amountAfter' | 'amountImprisoned' | 'amountConsumed'
>): number => {
  return amountBefore - amountAfter - amountImprisoned - amountConsumed;
};

export const calculateBattleUnitLosses = ({
  amountBefore,
  amountAfter,
  amountHospitalized,
  amountImprisoned,
  amountBandaged,
  amountConsumed,
}: Pick<
  BattleUnit,
  | 'amountBefore'
  | 'amountAfter'
  | 'amountHospitalized'
  | 'amountImprisoned'
  | 'amountBandaged'
  | 'amountConsumed'
>) => {
  const casualties = calculateBattleUnitCasualties({
    amountBefore,
    amountAfter,
    amountImprisoned,
    amountConsumed,
  });

  return {
    casualties,
    dead: casualties - amountHospitalized - amountBandaged,
  };
};

export type CombatUnit = BattleUnit &
  Pick<
    Unit,
    'unitWheatConsumption' | 'baseRecruitmentCost' | 'unitCarryCapacity'
  >;

export const calculateCombatStatistics = (
  units: readonly Omit<CombatUnit, 'unitCarryCapacity'>[],
): Omit<BattleStatistics, 'points'> => {
  let supplyBefore = 0;
  let supplyLost = 0;
  let resourcesLost = 0;

  for (const unit of units) {
    const { casualties } = calculateBattleUnitLosses(unit);
    let resourceCost = 0;

    for (const cost of unit.baseRecruitmentCost) {
      resourceCost += cost;
    }

    supplyBefore += unit.amountBefore * unit.unitWheatConsumption;
    supplyLost += casualties * unit.unitWheatConsumption;
    resourcesLost += resourceCost * (casualties - unit.amountBandaged);
  }

  return { supplyBefore, supplyLost, resourcesLost };
};

export const calculateSurvivingCarryCapacity = (
  units: readonly Pick<CombatUnit, 'amountAfter' | 'unitCarryCapacity'>[],
): number => {
  let totalCarryCapacity = 0;

  for (const { amountAfter, unitCarryCapacity } of units) {
    totalCarryCapacity += amountAfter * unitCarryCapacity;
  }

  return totalCarryCapacity;
};

export const calculateLootableCarryCapacity = (
  availableResources: ResourceBundle,
  carryCapacity: number,
  crannyCapacity: number,
): number => {
  let totalAvailableResources = 0;

  for (const amount of availableResources) {
    totalAvailableResources += amount;
  }

  const totalLootableResources = Math.max(
    totalAvailableResources - crannyCapacity,
    0,
  );

  return Math.min(carryCapacity, totalLootableResources);
};

export const distributeLoot = (
  availableResources: ResourceBundle,
  carryCapacity: number,
): ResourceBundle => {
  const loot: ResourceBundle = [0, 0, 0, 0];
  const available: ResourceBundle = [
    availableResources[0],
    availableResources[1],
    availableResources[2],
    availableResources[3],
  ];

  let remainingCapacity = Math.max(0, carryCapacity);

  while (remainingCapacity > 0) {
    let availableResourceCount = 0;

    for (const amount of available) {
      if (amount > 0) {
        availableResourceCount += 1;
      }
    }

    if (availableResourceCount === 0) {
      break;
    }

    const share = Math.max(
      1,
      Math.floor(remainingCapacity / availableResourceCount),
    );

    for (let index = 0; index < available.length; index += 1) {
      if (remainingCapacity <= 0) {
        break;
      }

      if (available[index] <= 0) {
        continue;
      }

      const amount = Math.min(available[index], share, remainingCapacity);
      loot[index] += amount;
      available[index] -= amount;
      remainingCapacity -= amount;
    }
  }

  return loot;
};
