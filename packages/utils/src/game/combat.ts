import {
  buildings,
  wallDefenceByTribe,
} from '@pillage-first/game-assets/buildings';
import {
  calculateSmithyImprovedUnitValue,
  isSmithyUpgradeableUnit,
} from '@pillage-first/game-assets/utils/units';
import type {
  BattleStatistics,
  BattleUnit,
} from '@pillage-first/types/models/battle';
import type { BuildingId } from '@pillage-first/types/models/building';
import type {
  CombatHeroStats,
  CombatMode,
} from '@pillage-first/types/models/combat';
import type { Effect } from '@pillage-first/types/models/effect';
import type { ResourceBundle } from '@pillage-first/types/models/resource';
import type { Tile } from '@pillage-first/types/models/tile';
import type { Tribe } from '@pillage-first/types/models/tribe';
import type { TroopAmounts } from '@pillage-first/types/models/troop';
import type { Unit } from '@pillage-first/types/models/unit';
import { getEffectBreakdown } from './calculate-computed-effect';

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
    if (id === 'CRANNY' || id === 'TRAPPER' || id.endsWith('_WALL')) {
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
  wallLevel: number,
  residenceLevel: number,
  effectiveWallLevel = wallLevel,
) => {
  const { flatDefencePerLevel, bonusPerLevel, bonusGrowth } =
    wallDefenceByTribe[tribe];
  const multiplier =
    bonusGrowth === 'linear'
      ? 1 + bonusPerLevel * effectiveWallLevel
      : (1 + bonusPerLevel) ** effectiveWallLevel;

  return {
    flatDefence: flatDefencePerLevel * wallLevel + 2 * residenceLevel ** 2,
    wallMultiplier: Math.round(multiplier * 1000) / 1000,
  };
};

const getCombatLossExponent = (unitCount: number) => {
  const scaledUnitCount = Math.round(unitCount ** 0.015 * 10_000) / 10_000;

  return Math.max(1.2578, Math.min(1.5, 2 * (1.8592 - scaledUnitCount)));
};

const calculateLossRatio = (
  attack: number,
  defence: number,
  exponent: number,
) => {
  const strongerSide = Math.max(attack, defence);
  const weakerSide = Math.min(attack, defence);
  return strongerSide === 0 ? 1 : (weakerSide / strongerSide) ** exponent;
};

export const calculateScoutLossRate = (attack: number, defence: number) =>
  attack > defence ? calculateLossRatio(attack, defence, 1.5) : 1;

export const calculateCombatLossRates = (
  combatMode: CombatMode,
  attack: number,
  defence: number,
  unitCount: number,
) => {
  const exponent = getCombatLossExponent(unitCount);
  const ratio = calculateLossRatio(attack, defence, exponent);
  const winnerLossRate = combatMode === 'raid' ? ratio / (1 + ratio) : ratio;
  const loserLossRate = combatMode === 'raid' ? 1 - winnerLossRate : 1;

  return attack > defence
    ? { attacker: winnerLossRate, defender: loserLossRate }
    : { attacker: loserLossRate, defender: winnerLossRate };
};

type FightingTroop = {
  definition: Unit;
  smithyImprovementLevel: number;
  fighting: number;
};

export const calculateSiegePower = (
  troops: readonly FightingTroop[],
  siegeTier: 'siege-ram' | 'siege-catapult',
): number => {
  let power = 0;

  for (const { definition, smithyImprovementLevel, fighting } of troops) {
    if (definition.tier === siegeTier) {
      power +=
        fighting * (Math.round(200 * 1.0205 ** smithyImprovementLevel) / 200);
    }
  }

  return power;
};

export const getWorkingSiegePower = (
  siegePower: number,
  attack: number,
  defence: number,
  exponent = 1.5,
): number => {
  if (attack === 0) {
    return 0;
  }

  const ratio = (attack / defence) ** exponent;
  return siegePower * (ratio >= 1 ? 1 - 0.5 / ratio : 0.5 * ratio);
};

export const getEffectiveWallLevel = (
  level: number,
  durability: number,
  ramPower: number,
  attack: number,
  defence: number,
): number => {
  const workingPower =
    getWorkingSiegePower(ramPower, attack, defence) / durability;
  const wallStrength = (level * (level + 1)) / 8;
  const halfway = Math.ceil(level / 2);

  for (let effectiveLevel = 0; effectiveLevel < level; effectiveLevel += 1) {
    const remaining = 2 * effectiveLevel - level;
    const levelsBelowHalfway = halfway - 1 - effectiveLevel;

    // Suppression below the halfway point uses a steeper damage curve.
    const requiredPower =
      remaining >= 0
        ? wallStrength - (remaining * (remaining + 1)) / 8
        : wallStrength +
          5 +
          ((24.875 + 0.625 * levelsBelowHalfway) * levelsBelowHalfway) / 2;

    if (workingPower >= requiredPower) {
      return effectiveLevel;
    }
  }

  return level;
};

export const getWallLevelAfterAttack = (
  level: number,
  durability: number,
  ramPower: number,
  attack: number,
  defence: number,
  unitCount: number,
): number => {
  const workingPower =
    getWorkingSiegePower(
      ramPower,
      attack,
      defence,
      getCombatLossExponent(unitCount),
    ) / durability;

  const wallStrength = (level * (level + 1) + 1) / 8;

  for (let nextLevel = 0; nextLevel < level; nextLevel += 1) {
    const remainingStrength =
      nextLevel === 0 ? 0 : (nextLevel * (nextLevel + 1) + 1) / 8;

    if (workingPower >= wallStrength - remainingStrength) {
      return nextLevel;
    }
  }

  return level;
};

export const getHeroCombatMultiplier = (bonus: number) => 1 + bonus / 1000;

const calculateImprovedStrength = (
  { definition, fighting, smithyImprovementLevel }: FightingTroop,
  baseValue: number,
) => {
  if (!isSmithyUpgradeableUnit(definition)) {
    return baseValue * fighting;
  }

  const unitStrength = calculateSmithyImprovedUnitValue({
    baseValue,
    level: smithyImprovementLevel,
    upkeep: definition.unitWheatConsumption,
  });

  return (Math.round(unitStrength * 10_000) / 10_000) * fighting;
};

export const calculateScoutStrength = (
  troops: readonly FightingTroop[],
  side: 'attacker' | 'defender',
) => {
  const baseValue = side === 'attacker' ? 35 : 20;

  let strength = 0;

  for (const troop of troops) {
    if (troop.definition.tier === 'scout') {
      strength += calculateImprovedStrength(troop, baseValue);
    }
  }

  return strength;
};

export const calculateTroopStrength = (
  troops: readonly FightingTroop[],
  hero: CombatHeroStats | null,
  side: 'attacker' | 'defender',
) => {
  let infantry = 0;
  let cavalry = 0;
  let heroMultiplier = 1;

  for (const troop of troops) {
    const { definition, fighting } = troop;
    if (fighting === 0) {
      continue;
    }

    if (definition.id === 'HERO') {
      const { mounted, attackPower, attackBonus, defenceBonus } = hero!;

      if (side === 'defender' || !mounted) {
        infantry += attackPower;
      }
      if (side === 'defender' || mounted) {
        cavalry += attackPower;
      }

      const bonus = side === 'attacker' ? attackBonus : defenceBonus;
      heroMultiplier = getHeroCombatMultiplier(bonus);
      continue;
    }

    const improved = (baseValue: number) => {
      return calculateImprovedStrength(troop, baseValue);
    };

    if (side === 'defender') {
      infantry += improved(definition.infantryDefence);
      cavalry += improved(definition.cavalryDefence);
    } else if (definition.category === 'cavalry') {
      cavalry += improved(definition.attack);
    } else {
      infantry += improved(definition.attack);
    }
  }

  return {
    infantry: infantry * heroMultiplier,
    cavalry: cavalry * heroMultiplier,
  };
};

export type CombatEffects = {
  effects: readonly Effect[];
  tileId: Tile['id'];
};

export const applyCombatEffects = (
  points: number,
  effectId: Extract<
    Effect['id'],
    | 'attack'
    | 'defence'
    | 'infantryDefence'
    | 'cavalryDefence'
    | 'defenceBonus'
    | 'buildingDurability'
  >,
  context?: CombatEffects,
): number => {
  if (!context?.effects.length) {
    return points;
  }

  const {
    serverEffectValue,
    combinedBonusEffectValue,
    buildingEffectValues,
    heroEffectValues,
    oasisEffectValues,
    artifactEffectValues,
    troopEffectValues,
  } = getEffectBreakdown(effectId, context.effects, context.tileId);

  let basePoints = points;

  for (const { base } of [
    buildingEffectValues,
    heroEffectValues,
    oasisEffectValues,
    artifactEffectValues,
    troopEffectValues,
  ]) {
    for (const value of base) {
      basePoints += value;
    }
  }

  return Math.max(0, basePoints * combinedBonusEffectValue * serverEffectValue);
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

export const getSurvivorsAndCasualties = (units: readonly BattleUnit[]) => {
  const survivors: TroopAmounts = {};
  const casualties: TroopAmounts = {};

  for (const unit of units) {
    const { unitId, amountAfter } = unit;
    const losses = calculateBattleUnitCasualties(unit);

    if (amountAfter > 0) {
      survivors[unitId] = (survivors[unitId] ?? 0) + amountAfter;
    }

    if (losses > 0) {
      casualties[unitId] = (casualties[unitId] ?? 0) + losses;
    }
  }

  return { survivors, casualties };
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

type CombatStatistics = Omit<BattleStatistics, 'points'>;

export const createCombatStatistics = (): CombatStatistics => ({
  supplyBefore: 0,
  supplyLost: 0,
  resourcesLost: 0,
  resourcesLostByType: [0, 0, 0, 0],
});

export const addCombatUnitStatistics = (
  statistics: CombatStatistics,
  unit: BattleUnit,
  {
    unitWheatConsumption,
    baseRecruitmentCost,
  }: Pick<Unit, 'unitWheatConsumption' | 'baseRecruitmentCost'>,
): void => {
  const casualties = calculateBattleUnitCasualties(unit);
  const replacements = casualties - unit.amountBandaged;

  for (const [index, cost] of baseRecruitmentCost.entries()) {
    const loss = cost * replacements;
    statistics.resourcesLostByType[index] += loss;
    statistics.resourcesLost += loss;
  }

  statistics.supplyBefore += unit.amountBefore * unitWheatConsumption;
  statistics.supplyLost += casualties * unitWheatConsumption;
};

export const calculateCombatStatistics = (
  units: readonly Omit<CombatUnit, 'unitCarryCapacity'>[],
): CombatStatistics => {
  const statistics = createCombatStatistics();

  for (const unit of units) {
    addCombatUnitStatistics(statistics, unit, unit);
  }

  return statistics;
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
