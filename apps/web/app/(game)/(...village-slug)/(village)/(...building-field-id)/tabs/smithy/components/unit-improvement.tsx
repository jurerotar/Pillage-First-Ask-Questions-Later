import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import {
  calculateUnitUpgradeCostForLevel,
  calculateUnitUpgradeDurationForLevel,
} from '@pillage-first/game-assets/utils/units';
import { UnitCardContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-card';
import { useUnitImprovementLevel } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/hooks/use-unit-improvement-level';
import { ErrorBag } from 'app/(game)/(...village-slug)/components/error-bag';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useResourceAvailability } from 'app/(game)/(...village-slug)/hooks/current-village/use-has-enough-resources';
import { useHasEnoughStorageCapacity } from 'app/(game)/(...village-slug)/hooks/current-village/use-has-enough-storage-capacity';
import { useMeetsBuildingRequirements } from 'app/(game)/(...village-slug)/hooks/current-village/use-village-building';
import { useComputedEffect } from 'app/(game)/(...village-slug)/hooks/use-computed-effect';
import { useCreateEvent } from 'app/(game)/(...village-slug)/hooks/use-create-event';
import { useDeveloperSettings } from 'app/(game)/(...village-slug)/hooks/use-developer-settings';
import { useEventsByType } from 'app/(game)/(...village-slug)/hooks/use-events-by-type';
import { usePreferences } from 'app/(game)/(...village-slug)/hooks/use-preferences';
import { CurrentVillageLiveResourcesSnapshotContext } from 'app/(game)/(...village-slug)/providers/current-village-live-resources-context';
import { currentVillageCacheKey } from 'app/(game)/constants/query-keys';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { formatTime } from 'app/utils/time';

export const UnitImprovement = () => {
  const { unitId } = use(UnitCardContext);
  const { t } = useTranslation();
  const currentResources = use(CurrentVillageLiveResourcesSnapshotContext);
  const { developerSettings } = useDeveloperSettings();
  const { currentVillage } = useCurrentVillage();
  const { total: unitImprovementDurationModifier } = useComputedEffect(
    'unitImprovementDuration',
  );
  const { createEvent: createUnitImprovementEvent } =
    useCreateEvent('unitImprovement');
  const { preferences } = usePreferences();
  const navigate = useNavigate();
  const { unitVirtualLevel, isMaxLevel } = useUnitImprovementLevel(unitId);
  const { eventsByType: unitImprovementEvents } =
    useEventsByType('unitImprovement');

  const currentVillageUnitImprovementEvents = unitImprovementEvents.filter(
    ({ villageId }) => currentVillage.id === villageId,
  );
  const hasOngoingCurrentVillageImprovementEvents =
    currentVillageUnitImprovementEvents.length > 0;

  const { isFreeUnitImprovementEnabled, isInstantUnitImprovementEnabled } =
    developerSettings;

  const unitUpgradeDuration = (() => {
    if (isInstantUnitImprovementEnabled) {
      return 0;
    }

    return (
      unitImprovementDurationModifier *
      calculateUnitUpgradeDurationForLevel(unitId, unitVirtualLevel + 1)
    );
  })();

  const upgradeCost = (() => {
    if (isFreeUnitImprovementEnabled) {
      return [0, 0, 0, 0];
    }

    return calculateUnitUpgradeCostForLevel(unitId, unitVirtualLevel + 1);
  })();

  const { errorBag: hasEnoughResourcesErrorBag } =
    useResourceAvailability(upgradeCost);
  const { errorBag: hasEnoughWarehouseCapacityErrorBag } =
    useHasEnoughStorageCapacity('warehouseCapacity', upgradeCost);
  const { errorBag: hasEnoughGranaryCapacityErrorBag } =
    useHasEnoughStorageCapacity('granaryCapacity', upgradeCost);

  const hasRequiredSmithyLevel = useMeetsBuildingRequirements([
    ['SMITHY', unitVirtualLevel + 1],
  ]);

  const errorBag = [
    ...hasEnoughResourcesErrorBag,
    ...hasEnoughWarehouseCapacityErrorBag,
    ...hasEnoughGranaryCapacityErrorBag,
  ];

  if (!hasRequiredSmithyLevel) {
    errorBag.push(t('Your Smithy level is too low to start next upgrade.'));
  }

  if (hasOngoingCurrentVillageImprovementEvents) {
    errorBag.push(t('Smithy is currently busy.'));
  }

  const canUpgrade = errorBag.length === 0;

  const upgradeUnit = async () => {
    if (preferences.isAutomaticNavigationAfterUnitUpgradeEnabled) {
      await navigate('..', { relative: 'path' });
    }

    createUnitImprovementEvent({
      unitId,
      level: unitVirtualLevel + 1,
      cachesToClearImmediately: [[currentVillageCacheKey, currentVillage.slug]],
    });
  };

  if (isMaxLevel) {
    return (
      <section className="flex flex-col gap-2">
        <Text as="h3">{t('Improvement')}</Text>
        <Text className="text-green-600">
          {t('{{unit}} is fully upgraded', {
            unit: t(`UNITS.${unitId}.NAME`),
          })}
        </Text>
      </section>
    );
  }

  return (
    <>
      <section className="flex flex-col gap-2">
        <Text as="h3">
          {t('Improvement cost and duration for level {{level}}', {
            level: unitVirtualLevel + 1,
          })}
        </Text>
        <div className="flex gap-2 items-center flex-wrap">
          <Resources
            availableResources={currentResources}
            resources={upgradeCost}
          />
          <div className="flex items-center gap-1">
            <Icon
              className="size-5"
              type="barracksTrainingDuration"
            />
            {formatTime(unitUpgradeDuration)}
          </div>
        </div>
      </section>
      <section className="flex flex-col gap-2">
        <Button
          size="fit"
          variant="default"
          disabled={!canUpgrade}
          onClick={upgradeUnit}
        >
          {t('Upgrade to level {{level}}', { level: unitVirtualLevel + 1 })}
        </Button>
        <ErrorBag errorBag={errorBag} />
      </section>
    </>
  );
};
