import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import type { TroopTrainingBuildingId } from '@pillage-first/types/models/building';
import { defaultTroopTrainingDurationEffect } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/troop-training-building-config';
import { UnitCardContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-card';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';
import { useComputedEffect } from 'app/(game)/(...village-slug)/hooks/use-computed-effect';
import { CurrentVillageLiveResourcesSnapshotContext } from 'app/(game)/(...village-slug)/providers/current-village-live-resources-context';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { formatTime } from 'app/utils/time';

const greatTroopTrainingBuildingIds = new Set<TroopTrainingBuildingId>([
  'GREAT_BARRACKS',
  'GREAT_STABLE',
]);

export const UnitCost = () => {
  const { unitId, troopTrainingConfig } = use(UnitCardContext);
  const { t } = useTranslation();
  const currentResources = use(CurrentVillageLiveResourcesSnapshotContext);
  const { baseRecruitmentDuration, baseRecruitmentCost } =
    getUnitDefinition(unitId);
  const durationEffect =
    troopTrainingConfig?.durationEffect ?? defaultTroopTrainingDurationEffect;
  const { total: trainingDurationModifier } = useComputedEffect(durationEffect);

  const costModifier =
    troopTrainingConfig !== null &&
    greatTroopTrainingBuildingIds.has(troopTrainingConfig.buildingId)
      ? 3
      : 1;

  const recruitmentCost = baseRecruitmentCost.map(
    (cost) => cost * costModifier,
  );

  return (
    <section className="flex flex-col gap-2">
      <Text as="h3">{t('Cost and training duration')}</Text>
      <div className="flex gap-2 items-start justify-start flex-wrap">
        <Resources
          availableResources={currentResources}
          resources={recruitmentCost}
        />
        <div className="flex gap-1 items-center">
          <Icon
            className="size-5"
            type={durationEffect}
          />
          <span>
            {formatTime(
              baseRecruitmentDuration *
                (troopTrainingConfig ? trainingDurationModifier : 1),
            )}
          </span>
        </div>
      </div>
    </section>
  );
};
