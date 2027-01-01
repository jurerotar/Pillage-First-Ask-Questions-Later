import type { BuildingField } from '@pillage-first/types/models/building-field';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import {
  type BuildingLevelRequirement,
  findVillageBuilding,
  meetsBuildingRequirements,
} from 'app/(game)/(...village-slug)/utils/village-buildings';

export const useVillageBuilding = (
  buildingId: BuildingField['buildingId'],
  minimumLevel = 0,
) => {
  const { currentVillage } = useCurrentVillage();

  return findVillageBuilding(
    currentVillage.buildingFields,
    buildingId,
    minimumLevel,
  );
};

export const useMeetsBuildingRequirements = (
  requirements: BuildingLevelRequirement[],
) => {
  const { currentVillage } = useCurrentVillage();

  return meetsBuildingRequirements(currentVillage.buildingFields, requirements);
};
