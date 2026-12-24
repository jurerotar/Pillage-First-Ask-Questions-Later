import type { BuildingField } from '@pillage-first/types/models/building-field';

export type BuildingLevelRequirement = [
  buildingId: BuildingField['buildingId'],
  level: number,
];

export const findVillageBuilding = (
  fields: BuildingField[],
  buildingId: BuildingField['buildingId'],
  minimumLevel = 0,
) => {
  return fields.find(
    (field) => field.buildingId === buildingId && field.level >= minimumLevel,
  );
};

export const meetsBuildingRequirements = (
  fields: BuildingField[],
  requirements: BuildingLevelRequirement[],
) => {
  return requirements.every(([buildingId, level]) =>
    findVillageBuilding(fields, buildingId, level),
  );
};
