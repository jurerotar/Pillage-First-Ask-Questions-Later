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
  units: UnitSelection[];
};

export type CatapultTargetsConfirmationOption = {
  type: 'catapultTargets';
  targetCount: 1 | 2;
};

const hasCatapultsSelected = (units: UnitSelection[]) => {
  return units.some(
    (unit) => unit.selected > 0 && unit.tier === 'siege-catapult',
  );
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
  data: Pick<CatapultTargetData, 'catapultTargets'>,
  option: CatapultTargetsConfirmationOption,
) => {
  const catapultTargets = data.catapultTargets ?? [];

  return Array.from(
    { length: option.targetCount },
    (_, index) => catapultTargets[index] ?? 'random',
  );
};

export const useCatapultTargets = (targetTribe: Tribe | undefined) => {
  const rallyPointLevel = useVillageBuilding('RALLY_POINT')?.level ?? 0;

  const catapultTargetBuildingIds = useMemo(() => {
    return getCatapultTargetBuildingIds(rallyPointLevel, targetTribe);
  }, [rallyPointLevel, targetTribe]);

  const getCatapultConfirmationOption = useCallback(
    (data: CatapultTargetData): CatapultTargetsConfirmationOption | null => {
      if (data.action !== 'attack' || !hasCatapultsSelected(data.units)) {
        return null;
      }

      return {
        type: 'catapultTargets',
        targetCount: getCatapultTargetCount(
          rallyPointLevel,
          getSelectedCatapultCount(data.units),
        ),
      };
    },
    [rallyPointLevel],
  );

  return {
    catapultTargetBuildingIds,
    getCatapultConfirmationOption,
  };
};
