import {
  mapResourceBundle,
  type Resource,
  type ResourceBundle,
  type Resources,
} from '@pillage-first/types/models/resource';
import type { Tribe } from '@pillage-first/types/models/tribe';
import type { Unit } from '@pillage-first/types/models/unit';
import {
  egyptianUnits,
  gaulUnits,
  hunUnits,
  natarianUnits,
  natureUnits,
  romanUnits,
  spartanUnits,
  teutonUnits,
  unitsMap,
} from '../units';

export const getUnitDefinition = (unitId: Unit['id']): Unit => {
  return unitsMap.get(unitId)!;
};

// Nature units have a combat supply value and zero village upkeep.
export const getUnitWheatUpkeep = ({
  tribe,
  unitWheatConsumption,
}: Unit): number => {
  return tribe === 'nature' ? 0 : unitWheatConsumption;
};

export const getUnitsByTribe = (tribe: Tribe): Unit[] => {
  switch (tribe) {
    case 'egyptians': {
      return egyptianUnits;
    }
    case 'romans': {
      return romanUnits;
    }
    case 'gauls': {
      return gaulUnits;
    }
    case 'huns': {
      return hunUnits;
    }
    case 'natars': {
      return natarianUnits;
    }
    case 'nature': {
      return natureUnits;
    }
    case 'spartans': {
      return spartanUnits;
    }
    case 'teutons': {
      return teutonUnits;
    }
  }
};

export const getUnitsByTribeWithHero = (tribe: Tribe): Unit[] => {
  return [...getUnitsByTribe(tribe), getUnitDefinition('HERO')];
};

export const isSmithyUpgradeableUnit = ({ category }: Unit): boolean => {
  return category !== 'administration';
};

export const getSmithyUpgradeableUnitsByTribe = (tribe: Tribe): Unit[] => {
  return getUnitsByTribe(tribe).filter(isSmithyUpgradeableUnit);
};

export const getSettlerUnitIdByTribe = (tribe: Tribe): Unit['id'] => {
  const unitsByTribe = getUnitsByTribe(tribe);
  return unitsByTribe.find(({ tier }) => tier === 'settler')!.id;
};

export const getUnitByTribeAndTier = (
  tribe: Tribe,
  tier: Unit['tier'],
): Unit => {
  const unitsByTribe = getUnitsByTribe(tribe);
  return unitsByTribe.find(({ tier: unitTier }) => unitTier === tier)!;
};

export const calculateMaxUnits = (
  resources: Resources,
  costs: number[],
): number => {
  const resourceKeys: Resource[] = ['wood', 'clay', 'iron', 'wheat'];

  const maxUnitsPerResource = resourceKeys.map((resource, index) =>
    costs[index] > 0
      ? Math.floor(resources[resource] / costs[index])
      : Number.POSITIVE_INFINITY,
  );

  return Math.min(...maxUnitsPerResource);
};

export const calculateUnitUpgradeCostForLevel = (
  unitId: Unit['id'],
  level: number,
): ResourceBundle => {
  const { baseRecruitmentCost } = getUnitDefinition(unitId);

  const unitUpgradeCostModifier = 1.2;

  return mapResourceBundle(
    baseRecruitmentCost,
    (resource) =>
      Math.ceil((5 * resource * unitUpgradeCostModifier ** (level - 1)) / 5) *
      5,
  );
};

export const calculateUnitUpgradeDurationForLevel = (
  unitId: Unit['id'],
  level: number,
): number => {
  const { baseRecruitmentDuration } = getUnitDefinition(unitId);

  const unitUpgradeDurationModifier = 1.15;

  return (
    Math.ceil(
      (baseRecruitmentDuration * unitUpgradeDurationModifier ** (level - 1)) /
        10,
    ) * 10
  );
};

export const calculateSmithyImprovedUnitValue = ({
  baseValue,
  level,
  upkeep,
}: {
  baseValue: number;
  level: number;
  upkeep: number;
}): number => {
  const adjustedUpkeep = upkeep / 1.007;

  return (
    baseValue +
    (baseValue + (300 * adjustedUpkeep) / 7) * (1.007 ** level - 1) +
    adjustedUpkeep * 0.0021
  );
};

export const calculateUnitResearchCost = (
  unitId: Unit['id'],
): ResourceBundle => {
  const { baseRecruitmentCost, category, tier } = getUnitDefinition(unitId);

  const unitResearchCostModifier = (() => {
    if (tier === 'scout' || category === 'infantry') {
      return 10;
    }

    if (category === 'cavalry') {
      return 7;
    }

    if (category === 'siege') {
      return 5;
    }

    return 1.5;
  })();

  return mapResourceBundle(
    baseRecruitmentCost,
    (resource) => Math.ceil((resource * unitResearchCostModifier) / 5) * 5,
  );
};

export const calculateUnitResearchDuration = (unitId: Unit['id']): number => {
  const { baseRecruitmentDuration, tier, category } = getUnitDefinition(unitId);

  const unitResearchDurationModifier = (() => {
    if (tier === 'scout' || category === 'infantry') {
      return 8;
    }

    if (category === 'cavalry') {
      return 5;
    }

    if (category === 'siege') {
      return 3;
    }

    return 2;
  })();

  return (
    Math.ceil((baseRecruitmentDuration * unitResearchDurationModifier) / 5) * 5
  );
};
