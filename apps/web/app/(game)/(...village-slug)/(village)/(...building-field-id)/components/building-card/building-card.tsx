import { createContext, type PropsWithChildren, useMemo } from 'react';
import { getBuildingDefinition } from '@pillage-first/game-assets/utils/buildings';
import type { Building } from '@pillage-first/types/models/building';
import type { assessBuildingRequirements } from '@pillage-first/utils/game/building-requirements';

type BuildingCardProps = {
  buildingId: Building['id'];
  buildingInstanceNumber?: number;
  buildingConstructionReadinessAssessment?: ReturnType<
    typeof assessBuildingRequirements
  >;
  shouldAllowUnmetRequirementsForScheduledConstruction?: boolean;
};

type BuildingCardContextState = BuildingCardProps & {
  building: Building;
};

export const BuildingCardContext = createContext<BuildingCardContextState>(
  {} as BuildingCardContextState,
);

export const BuildingCard = ({
  buildingId,
  buildingInstanceNumber,
  buildingConstructionReadinessAssessment,
  shouldAllowUnmetRequirementsForScheduledConstruction,
  children,
}: PropsWithChildren<BuildingCardProps>) => {
  const building = getBuildingDefinition(buildingId);

  const value = useMemo(
    () => ({
      buildingId,
      building,
      buildingInstanceNumber,
      buildingConstructionReadinessAssessment,
      shouldAllowUnmetRequirementsForScheduledConstruction,
    }),
    [
      buildingId,
      building,
      buildingInstanceNumber,
      buildingConstructionReadinessAssessment,
      shouldAllowUnmetRequirementsForScheduledConstruction,
    ],
  );

  return (
    <BuildingCardContext value={value}>
      <article className="flex flex-col gap-2 relative">{children}</article>
    </BuildingCardContext>
  );
};
