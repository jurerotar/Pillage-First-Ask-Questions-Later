import { useCallback, useMemo } from 'react';
import type { CatapultTarget } from '@pillage-first/types/models/game-event';
import type { Tribe } from '@pillage-first/types/models/tribe';
import {
  getCatapultTargetBuildingIds,
  getCatapultTargetCount,
} from '@pillage-first/utils/game/combat';
import { useVillageBuilding } from 'app/(game)/(village-slug)/hooks/current-village/use-village-building';
import type { UnitSelection } from '../utils/schema';

type CatapultTargetData = {
  action: 'attack' | 'raid';
  catapultTargets?: CatapultTarget[];
};

export type CatapultTargetsConfirmationOption = {
  type: 'catapultTargets';
  targetCount: 1 | 2;
};

const getSelectedCatapultCount = (units: UnitSelection[]) => {
  let selectedCatapultCount = 0;

  for (const unit of units) {
    if (unit.tier !== 'siege-catapult') {
      continue;
    }

    selectedCatapultCount += unit.selected;
  }

  return selectedCatapultCount;
};

export const hasRequiredCatapultTargetData = (
  data: Pick<CatapultTargetData, 'catapultTargets'>,
  option: CatapultTargetsConfirmationOption,
) => {
  const catapultTargets = data.catapultTargets?.filter(Boolean) ?? [];

  return catapultTargets.length >= option.targetCount;
};

export const getDefaultCatapultTargets = (
  option: CatapultTargetsConfirmationOption,
): CatapultTarget[] =>
  Array.from({ length: option.targetCount }, () => 'random');

export const useCatapultTargets = (targetTribe: Tribe | undefined) => {
  const rallyPointLevel = useVillageBuilding('RALLY_POINT')?.level ?? 0;

  const catapultTargetBuildingIds = useMemo(() => {
    return getCatapultTargetBuildingIds(rallyPointLevel, targetTribe);
  }, [rallyPointLevel, targetTribe]);

  const getCatapultConfirmationOption = useCallback(
    (
      action: CatapultTargetData['action'],
      selectedUnits: UnitSelection[],
    ): CatapultTargetsConfirmationOption | null => {
      if (action !== 'attack') {
        return null;
      }

      const count = getSelectedCatapultCount(selectedUnits);

      if (count === 0) {
        return null;
      }

      return {
        type: 'catapultTargets',
        targetCount: getCatapultTargetCount(rallyPointLevel, count),
      };
    },
    [rallyPointLevel],
  );

  return {
    catapultTargetBuildingIds,
    getCatapultConfirmationOption,
  };
};
