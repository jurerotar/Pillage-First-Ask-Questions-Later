import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { getBuildingDataForLevel } from '@pillage-first/game-assets/utils/buildings';
import { BuildingCardContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/components/building-card/building-card';
import { BuildingFieldContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';
import { CurrentVillageLiveResourcesSnapshotContext } from 'app/(game)/(...village-slug)/providers/current-village-live-resources-context';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { formatTime } from 'app/utils/time';

export const BuildingCost = () => {
  const { t } = useTranslation();
  const { buildingId } = use(BuildingCardContext);
  const { virtualLevel, buildingDuration } = use(BuildingFieldContext);
  const currentResources = use(CurrentVillageLiveResourcesSnapshotContext);

  const { nextLevelBuildingDuration, nextLevelResourceCost, isMaxLevel } =
    getBuildingDataForLevel(buildingId, virtualLevel);

  const formattedTime = formatTime(
    buildingDuration * nextLevelBuildingDuration,
  );

  if (isMaxLevel) {
    return null;
  }

  return (
    <section className="flex flex-col flex-wrap gap-2 justify-center">
      <Text as="h3">{t('Cost and duration')}</Text>
      <div className="flex gap-2 items-center flex-wrap">
        <Resources
          availableResources={currentResources}
          resources={nextLevelResourceCost}
        />
        <span className="flex gap-1 items-center">
          <Icon
            type="buildingDuration"
            className="size-5"
          />
          {formattedTime}
        </span>
      </div>
    </section>
  );
};
