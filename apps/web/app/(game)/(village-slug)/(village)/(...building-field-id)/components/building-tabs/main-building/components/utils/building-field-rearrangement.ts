import type { BuildingField } from '@pillage-first/types/models/building-field';

export const villageViewBuildingFieldIds = Array.from(
  { length: 22 },
  (_, index) => index + 19,
);

const swappableBuildingFieldIds = new Set<BuildingField['id']>(
  villageViewBuildingFieldIds.slice(0, 20),
);

export const isSwappableBuildingField = (
  buildingFieldId: BuildingField['id'],
) => {
  return swappableBuildingFieldIds.has(buildingFieldId);
};
