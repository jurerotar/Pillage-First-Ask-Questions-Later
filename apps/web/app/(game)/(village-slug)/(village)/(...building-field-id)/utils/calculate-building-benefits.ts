import {
  type CalculatedCumulativeEffect,
  calculateBuildingEffectValues,
} from '@pillage-first/game-assets/utils/buildings';
import { getWallBuildingId } from '@pillage-first/game-assets/village';
import type { Building } from '@pillage-first/types/models/building';
import type { Tribe } from '@pillage-first/types/models/tribe';
import { getBuildingDefence } from '@pillage-first/utils/game/combat';
import { combineDefenceEffects } from './combine-defence-effects';

export const calculateBuildingBenefits = (
  building: Building,
  level: number,
  tribe: Tribe,
): CalculatedCumulativeEffect[] => {
  const nextLevel = Math.min(level + 1, building.maxLevel);

  if (building.id === 'RESIDENCE') {
    return [
      ...calculateBuildingEffectValues(building, level, tribe),
      {
        effectId: 'defence',
        type: 'base',
        currentLevelValue: getBuildingDefence(tribe, 0, level).flatDefence,
        nextLevelValue: getBuildingDefence(tribe, 0, nextLevel).flatDefence,
        areEffectValuesRising: true,
      },
    ];
  }

  if (building.id !== getWallBuildingId(tribe)) {
    return combineDefenceEffects(
      calculateBuildingEffectValues(building, level, tribe),
    );
  }

  const current = getBuildingDefence(tribe, level, 0);
  const next = getBuildingDefence(tribe, nextLevel, 0);

  return [
    {
      effectId: 'defence',
      type: 'base',
      currentLevelValue: current.flatDefence,
      nextLevelValue: next.flatDefence,
      areEffectValuesRising: true,
    },
    {
      effectId: 'defenceBonus',
      type: 'bonus',
      currentLevelValue: current.wallMultiplier,
      nextLevelValue: next.wallMultiplier,
      areEffectValuesRising: true,
    },
  ];
};
