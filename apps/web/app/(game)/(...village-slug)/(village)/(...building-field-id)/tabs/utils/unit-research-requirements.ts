import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import type {
  Unit,
  UnitResearchRequirement,
} from '@pillage-first/types/models/unit';
import type { Village } from '@pillage-first/types/models/village';
import { findVillageBuilding } from 'app/(game)/(...village-slug)/utils/village-buildings';

type AssessedResearchRequirement = UnitResearchRequirement & {
  fulfilled: boolean;
};

type AssessUnitResearchReadinessReturn = {
  unitId: Unit['id'];
  canResearch: boolean;
  assessedRequirements: AssessedResearchRequirement[];
};

export const assessUnitResearchReadiness = (
  unitId: Unit['id'],
  village: Village,
): AssessUnitResearchReadinessReturn => {
  const { researchRequirements } = getUnitDefinition(unitId);

  const assessedRequirements: AssessedResearchRequirement[] =
    researchRequirements.map((requirement) => {
      const fulfilled = !!findVillageBuilding(
        village.buildingFields,
        requirement.buildingId,
        requirement.level,
      );

      return {
        ...requirement,
        fulfilled,
      };
    });

  const canResearch =
    assessedRequirements.length > 0
      ? assessedRequirements.every(({ fulfilled }) => fulfilled)
      : true;

  return {
    unitId,
    canResearch,
    assessedRequirements,
  };
};
