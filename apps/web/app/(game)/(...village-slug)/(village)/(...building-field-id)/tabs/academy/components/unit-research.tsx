import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import {
  calculateUnitResearchCost,
  calculateUnitResearchDuration,
} from '@pillage-first/game-assets/utils/units';
import { UnitCardContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-card';
import { useUnitResearch } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/hooks/use-unit-research';
import { assessUnitResearchReadiness } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/utils/unit-research-requirements';
import { ErrorBag } from 'app/(game)/(...village-slug)/components/error-bag';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useResourceAvailability } from 'app/(game)/(...village-slug)/hooks/current-village/use-has-enough-resources';
import { useHasEnoughStorageCapacity } from 'app/(game)/(...village-slug)/hooks/current-village/use-has-enough-storage-capacity';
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

export const UnitResearch = () => {
  const { unitId } = use(UnitCardContext);
  const { t } = useTranslation();
  const currentResources = use(CurrentVillageLiveResourcesSnapshotContext);
  const { isUnitResearched } = useUnitResearch();
  const { developerSettings } = useDeveloperSettings();
  const { total: unitResearchDurationModifier } = useComputedEffect(
    'unitResearchDuration',
  );
  const hasResearched = isUnitResearched(unitId);
  const { createEvent: createUnitResearchEvent } =
    useCreateEvent('unitResearch');
  const { preferences } = usePreferences();
  const navigate = useNavigate();
  const { currentVillage } = useCurrentVillage();
  const { hasEvents: hasResearchEventsOngoing, eventsByType: researchEvents } =
    useEventsByType('unitResearch');

  const { isFreeUnitResearchEnabled, isInstantUnitResearchEnabled } =
    developerSettings;

  const unitResearchDuration = (() => {
    if (isInstantUnitResearchEnabled) {
      return 0;
    }

    return unitResearchDurationModifier * calculateUnitResearchDuration(unitId);
  })();

  const researchCost = (() => {
    if (isFreeUnitResearchEnabled) {
      return [0, 0, 0, 0];
    }

    return calculateUnitResearchCost(unitId);
  })();

  const { canResearch } = assessUnitResearchReadiness(unitId, currentVillage);

  const { errorBag: hasEnoughResourcesErrorBag } =
    useResourceAvailability(researchCost);
  const { errorBag: hasEnoughWarehouseCapacityErrorBag } =
    useHasEnoughStorageCapacity('warehouseCapacity', researchCost);
  const { errorBag: hasEnoughGranaryCapacityErrorBag } =
    useHasEnoughStorageCapacity('granaryCapacity', researchCost);

  const isThisUnitCurrentlyBeingResearched = researchEvents.some(
    ({ unitId: researchedUnitId }) => unitId === researchedUnitId,
  );

  if (isThisUnitCurrentlyBeingResearched) {
    return (
      <section className="flex flex-col gap-2">
        <Text as="h3">{t('Research')}</Text>
        <Text className="text-green-600">
          {t('{{unit}} is currently being researched', {
            unit: t(`UNITS.${unitId}.NAME`),
          })}
        </Text>
      </section>
    );
  }

  if (hasResearched) {
    return (
      <section className="flex flex-col gap-2">
        <Text as="h3">{t('Research')}</Text>
        <Text className="text-green-600">
          {t('{{unit}} researched', {
            unit: t(`UNITS.${unitId}.NAME`),
          })}
        </Text>
      </section>
    );
  }

  const errorBag = [
    ...hasEnoughResourcesErrorBag,
    ...hasEnoughWarehouseCapacityErrorBag,
    ...hasEnoughGranaryCapacityErrorBag,
  ];

  if (hasResearchEventsOngoing) {
    errorBag.push(t('Academy is already busy researching a different unit.'));
  }

  const canStartResearch = errorBag.length === 0;

  const researchUnit = async () => {
    if (preferences.isAutomaticNavigationAfterUnitResearchEnabled) {
      await navigate('..', { relative: 'path' });
    }

    createUnitResearchEvent({
      unitId,
      cachesToClearImmediately: [[currentVillageCacheKey, currentVillage.slug]],
    });
  };

  return (
    <>
      <section className="flex flex-col gap-2">
        <Text as="h3">{t('Research cost and duration')}</Text>
        <div className="flex gap-2 items-center flex-wrap">
          <Resources
            availableResources={currentResources}
            className="flex-wrap"
            resources={researchCost}
          />
          <div className="flex gap-1 items-center">
            <Icon
              className="size-5"
              type="barracksTrainingDuration"
            />
            {formatTime(unitResearchDuration)}
          </div>
        </div>
      </section>
      {canResearch && (
        <section className="flex flex-col gap-2">
          <Button
            onClick={researchUnit}
            variant="default"
            size="fit"
            disabled={!canStartResearch}
          >
            {t('Research {{unit}}', {
              unit: t(`UNITS.${unitId}.NAME`),
            })}
          </Button>
          <ErrorBag errorBag={errorBag} />
        </section>
      )}
    </>
  );
};
