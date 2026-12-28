import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import type { Unit } from '@pillage-first/types/models/unit';
import { useUnitResearch } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/hooks/use-unit-research';
import { VillageBuildingLink } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/village-building-link';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { findVillageBuilding } from 'app/(game)/(village-slug)/utils/village-buildings';

export const useUnitRecruitmentErrorBag = (unitId: Unit['id']) => {
  const { t } = useTranslation();
  const { isUnitResearched } = useUnitResearch();
  const { id, recruitmentRequirements } = getUnitDefinition(unitId);
  const { currentVillage } = useCurrentVillage();

  const errorBag: ReactNode[] = [];

  if (!isUnitResearched(id)) {
    errorBag.push(
      <Trans
        key="unit-research"
        i18nKey="You need to research {{unitName}} at the <academy/> before you can begin training."
        values={{ unitName: t(`UNITS.${id}.NAME`) }}
        components={{
          academy: (
            <VillageBuildingLink
              buildingId="ACADEMY"
              tab="unit-research"
            />
          ),
        }}
      />,
    );
  }

  for (const { buildingId, level } of recruitmentRequirements) {
    if (
      !findVillageBuilding(currentVillage.buildingFields, buildingId, level)
    ) {
      errorBag.push(
        t(
          '{{unitName}} requires {{buildingName}} of level {{level}} or higher to train.',
          {
            unitName: t(`UNITS.${id}.NAME`),
            buildingName: t(`BUILDINGS.${buildingId}.NAME`),
            level,
          },
        ),
      );
    }
  }

  return {
    errorBag,
  };
};
