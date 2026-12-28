import { clsx } from 'clsx';
import {
  createContext,
  Fragment,
  type PropsWithChildren,
  use,
  useMemo,
} from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import {
  calculateMaxUnits,
  calculateSmithyImprovedUnitValue,
  calculateUnitResearchCost,
  calculateUnitResearchDuration,
  calculateUnitUpgradeCostForLevel,
  calculateUnitUpgradeDurationForLevel,
  getUnitDefinition,
} from '@pillage-first/game-assets/utils/units';
import type {
  Building,
  TroopTrainingBuildingId,
} from '@pillage-first/types/models/building';
import type { TroopTrainingDurationEffectId } from '@pillage-first/types/models/effect';
import type { Unit } from '@pillage-first/types/models/unit';
import { assessUnitResearchReadiness } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/academy/utils/unit-research-requirements';
import { useUnitResearch } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/hooks/use-unit-research';
import { useUnitImprovementLevel } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/unit-production-buildings/components/hooks/use-unit-improvement-level';
import { useUnitRecruitmentErrorBag } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/unit-production-buildings/components/hooks/use-unit-recruitment-error-bag';
import { VillageBuildingLink } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/village-building-link';
import { BuildingFieldContext } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import { ErrorBag } from 'app/(game)/(village-slug)/components/error-bag';
import { Resources } from 'app/(game)/(village-slug)/components/resources';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useResourceAvailability } from 'app/(game)/(village-slug)/hooks/current-village/use-has-enough-resources';
import { useHasEnoughStorageCapacity } from 'app/(game)/(village-slug)/hooks/current-village/use-has-enough-storage-capacity';
import { useMeetsBuildingRequirements } from 'app/(game)/(village-slug)/hooks/current-village/use-village-building';
import { useComputedEffect } from 'app/(game)/(village-slug)/hooks/use-computed-effect';
import { useCreateEvent } from 'app/(game)/(village-slug)/hooks/use-create-event';
import { useDeveloperSettings } from 'app/(game)/(village-slug)/hooks/use-developer-settings';
import { useEventsByType } from 'app/(game)/(village-slug)/hooks/use-events-by-type';
import { usePreferences } from 'app/(game)/(village-slug)/hooks/use-preferences';
import { useVillageUnitCount } from 'app/(game)/(village-slug)/hooks/use-village-unit-count';
import { CurrentVillageLiveResourcesSnapshotContext } from 'app/(game)/(village-slug)/providers/current-village-live-resources-context';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import {
  currentVillageCacheKey,
  woundedTroopsCacheKey,
} from 'app/(game)/constants/query-keys';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Input } from 'app/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { Slider } from 'app/components/ui/slider';
import { useIntl } from 'app/hooks/use-intl';
import { formatTime } from 'app/utils/time';

const defaultTroopTrainingDurationEffect = 'barracksTrainingDuration';

const greatTroopTrainingBuildingIds = new Set<TroopTrainingBuildingId>([
  'GREAT_BARRACKS',
  'GREAT_STABLE',
]);

type TroopTrainingBuildingConfig = {
  buildingId: TroopTrainingBuildingId;
  durationEffect: TroopTrainingDurationEffectId;
  category: Unit['category'];
};

export const troopTrainingBuildingConfigMap = new Map<
  Building['id'],
  TroopTrainingBuildingConfig
>([
  [
    'BARRACKS',
    {
      buildingId: 'BARRACKS',
      durationEffect: 'barracksTrainingDuration',
      category: 'infantry',
    },
  ],
  [
    'STABLE',
    {
      buildingId: 'STABLE',
      durationEffect: 'stableTrainingDuration',
      category: 'cavalry',
    },
  ],
  [
    'WORKSHOP',
    {
      buildingId: 'WORKSHOP',
      durationEffect: 'workshopTrainingDuration',
      category: 'siege',
    },
  ],
  [
    'GREAT_BARRACKS',
    {
      buildingId: 'GREAT_BARRACKS',
      durationEffect: 'greatBarracksTrainingDuration',
      category: 'infantry',
    },
  ],
  [
    'GREAT_STABLE',
    {
      buildingId: 'GREAT_STABLE',
      durationEffect: 'greatStableTrainingDuration',
      category: 'cavalry',
    },
  ],
  [
    'RESIDENCE',
    {
      buildingId: 'RESIDENCE',
      durationEffect: 'residenceTrainingDuration',
      category: 'administration',
    },
  ],
]);

type UnitCardContextState = {
  unitId: Unit['id'];
  troopTrainingConfig: TroopTrainingBuildingConfig | null;
};

const UnitCardContext = createContext<UnitCardContextState>(
  {} as UnitCardContextState,
);

type UnitCardProps = {
  unitId: Unit['id'];
};

export const UnitCard = (props: PropsWithChildren<UnitCardProps>) => {
  const { unitId, children } = props;

  const { buildingField } = use(BuildingFieldContext);
  const troopTrainingConfig =
    buildingField === null
      ? null
      : (troopTrainingBuildingConfigMap.get(buildingField.buildingId) ?? null);

  const value = useMemo(() => {
    return {
      unitId,
      troopTrainingConfig,
    };
  }, [unitId, troopTrainingConfig]);

  return (
    <UnitCardContext value={value}>
      <article className="flex flex-col gap-2 relative [&>section:nth-of-type(2)]:!pt-0 [&>section:nth-of-type(2)]:!border-t-0">
        {children}
      </article>
    </UnitCardContext>
  );
};

type UnitOverviewProps = {
  showUnitLevel?: boolean;
};

export const UnitImprovementLevel = () => {
  const { unitId } = use(UnitCardContext);
  const { t } = useTranslation();
  const { unitLevel, unitVirtualLevel } = useUnitImprovementLevel(unitId);

  const ongoingUpgradeCount = unitVirtualLevel - unitLevel;

  return (
    <Text className="text-warning font-medium text-sm">
      {t('level {{unitLevel}}', { unitLevel })}
      {ongoingUpgradeCount > 0 && <span> (+ {ongoingUpgradeCount})</span>}
    </Text>
  );
};

export const UnitOverview = ({ showUnitLevel = false }: UnitOverviewProps) => {
  const { unitId } = use(UnitCardContext);
  const { t } = useTranslation();

  return (
    <section className="flex flex-col gap-2">
      <SectionHeader
        title={
          <div className="flex flex-wrap gap-2 items-center font-semibold">
            <Icon
              className="size-6 shrink-0"
              type={unitIdToUnitIconMapper(unitId)}
            />
            <Text as="h2">{t(`UNITS.${unitId}.NAME`)}</Text>
            {showUnitLevel && <UnitImprovementLevel />}
          </div>
        }
      >
        <InformationPopover ariaLabel={t(`UNITS.${unitId}.NAME`)}>
          <Text>{t(`UNITS.${unitId}.DESCRIPTION`)}</Text>
        </InformationPopover>
      </SectionHeader>
    </section>
  );
};

export const UnitOwnedTroops = () => {
  const { formatNumber } = useIntl();
  const { unitId } = use(UnitCardContext);
  const { t } = useTranslation();
  const { villageUnitCount } = useVillageUnitCount(unitId);

  const countItems = [
    {
      label: t('At home'),
      amount: villageUnitCount.atHome,
    },
    {
      label: t('In transit'),
      amount: villageUnitCount.inTransit,
    },
    {
      label: t('Stationed away'),
      amount: villageUnitCount.stationedAway,
    },
  ] as const;

  let totalCount = 0;

  for (const { amount } of countItems) {
    totalCount += amount;
  }

  return (
    <section className="flex gap-2">
      <span className="text-muted-foreground">
        {t('Owned by this village')}:
      </span>
      <Popover>
        <PopoverTrigger
          render={
            <button
              type="button"
              aria-label={t('Show own troops breakdown')}
              className="inline-flex gap-2 items-center w-fit px-0 py-0"
            >
              <span className="inline-flex gap-1 items-center underline">
                {formatNumber(totalCount)}
              </span>
            </button>
          }
        />
        <PopoverContent
          align="start"
          className="w-40 rounded-lg p-2 shadow-xl"
          side="bottom"
        >
          <div className="flex flex-col gap-1">
            {countItems.map(({ amount, label }) => (
              <Text
                className="flex items-center justify-between gap-4 text-sm"
                key={label}
              >
                <span className="text-muted-foreground">{label}</span>
                <div className="inline-flex gap-1 items-center">
                  <span className="font-medium">{formatNumber(amount)}</span>
                </div>
              </Text>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </section>
  );
};

type UnitAttributes = Record<
  | 'attack'
  | 'infantryDefence'
  | 'cavalryDefence'
  | 'unitSpeed'
  | 'unitCarryCapacity'
  | 'unitWheatConsumption',
  number
>;

export const UnitAttributes = () => {
  const { unitId } = use(UnitCardContext);
  const { t } = useTranslation();
  const { unitLevel, unitVirtualLevel } = useUnitImprovementLevel(unitId);

  const unit = getUnitDefinition(unitId);

  const dynamicAttributes: Pick<
    UnitAttributes,
    'attack' | 'infantryDefence' | 'cavalryDefence'
  > = {
    attack: unit.attack,
    infantryDefence: unit.infantryDefence,
    cavalryDefence: unit.cavalryDefence,
  };

  const staticAttributes: Pick<
    UnitAttributes,
    'unitSpeed' | 'unitCarryCapacity' | 'unitWheatConsumption'
  > = {
    unitSpeed: unit.unitSpeed,
    unitCarryCapacity: unit.unitCarryCapacity,
    unitWheatConsumption: unit.unitWheatConsumption,
  };

  return (
    <section className="flex flex-col gap-2">
      <Text as="h3">
        {t('Attributes at level {{level}}', { level: unitLevel })}
      </Text>
      <div className="flex gap-2 items-center">
        <div className="flex gap-2 flex-wrap">
          {Object.entries(dynamicAttributes).map(([key, value]) => (
            <span
              key={key}
              className="inline-flex whitespace-nowrap gap-1 items-center"
            >
              <Icon
                className="size-5"
                type={key as keyof UnitAttributes}
              />
              <Text>
                <span
                  className={clsx(
                    unitLevel !== unitVirtualLevel && 'text-warning',
                  )}
                >
                  {calculateSmithyImprovedUnitValue({
                    baseValue: value,
                    level: unitVirtualLevel,
                    upkeep: unit.unitWheatConsumption,
                  }).toFixed(1)}
                </span>
              </Text>
            </span>
          ))}
          {Object.entries(staticAttributes).map(([key, value]) => (
            <span
              key={key}
              className="inline-flex whitespace-nowrap gap-1 items-center"
            >
              <Icon
                className="size-5"
                type={key as keyof UnitAttributes}
              />
              <Text>{value}</Text>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
};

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

export const UnitRequirements = () => {
  const { unitId } = use(UnitCardContext);
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();

  const { assessedRequirements } = assessUnitResearchReadiness(
    unitId,
    currentVillage,
  );

  if (assessedRequirements.every(({ fulfilled }) => fulfilled)) {
    return null;
  }

  return (
    <section className="flex flex-col gap-2">
      <Text as="h3">{t('Requirements')}</Text>
      <ul className="flex gap-2 flex-wrap">
        {assessedRequirements.map((assessedRequirement, index) => (
          <Fragment key={assessedRequirement.buildingId}>
            <li className="whitespace-nowrap">
              <Text>
                <VillageBuildingLink
                  buildingId={assessedRequirement.buildingId}
                  tab={clsx(
                    assessedRequirement.buildingId === 'ACADEMY' &&
                      'unit-research',
                  )}
                />{' '}
                <span
                  className={clsx(
                    !assessedRequirement.fulfilled && 'text-destructive',
                  )}
                >
                  {t('level {{level}}', { level: assessedRequirement.level })}
                </span>
                {index !== assessedRequirements.length - 1 && ','}
              </Text>
            </li>
          </Fragment>
        ))}
      </ul>
    </section>
  );
};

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

export const UnitHealingCost = () => {
  const { unitId } = use(UnitCardContext);
  const { t } = useTranslation();
  const { developerSettings } = useDeveloperSettings();
  const { baseRecruitmentDuration, baseRecruitmentCost } =
    getUnitDefinition(unitId);
  const { total: hospitalTrainingDurationModifier } = useComputedEffect(
    'hospitalTrainingDuration',
  );

  const { isFreeUnitTrainingEnabled, isInstantUnitTrainingEnabled } =
    developerSettings;

  const individualHealingCost = isFreeUnitTrainingEnabled
    ? [0, 0, 0, 0]
    : baseRecruitmentCost;
  const perUnitHealingDuration = isInstantUnitTrainingEnabled
    ? 0
    : Math.ceil(
        hospitalTrainingDurationModifier * baseRecruitmentDuration * 0.5,
      );

  return (
    <section className="flex flex-col gap-2 pt-2 border-t border-border">
      <Text as="h3">{t('Cost and healing duration')}</Text>
      <div className="flex gap-2 items-start justify-start flex-wrap">
        <Resources resources={individualHealingCost} />
        <div className="flex gap-1 items-center">
          <Icon
            className="size-5"
            type="hospitalTrainingDuration"
          />
          {formatTime(perUnitHealingDuration)}
        </div>
      </div>
    </section>
  );
};

export const UnitRecruitment = () => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { unitId, troopTrainingConfig } = use(UnitCardContext);
  const { developerSettings } = useDeveloperSettings();
  const currentResources = use(CurrentVillageLiveResourcesSnapshotContext);
  const { baseRecruitmentCost, baseRecruitmentDuration, unitWheatConsumption } =
    getUnitDefinition(unitId);
  const durationEffect =
    troopTrainingConfig?.durationEffect ?? defaultTroopTrainingDurationEffect;
  const { total } = useComputedEffect(durationEffect);
  const { createEvent: createTroopTrainingEvent } =
    useCreateEvent('troopTraining');
  const { errorBag } = useUnitRecruitmentErrorBag(unitId);

  const { isFreeUnitTrainingEnabled, isInstantUnitTrainingEnabled } =
    developerSettings;

  const individualUnitRecruitmentCost = (() => {
    if (isFreeUnitTrainingEnabled) {
      return [0, 0, 0, 0];
    }

    // Great barracks/stable have 3x the cost
    if (
      ['greatBarracksTrainingDuration', 'greatStableTrainingDuration'].includes(
        durationEffect,
      )
    ) {
      return baseRecruitmentCost.map((cost) => cost * 3);
    }

    return baseRecruitmentCost;
  })();

  const individualUnitRecruitmentDuration = (() => {
    if (isInstantUnitTrainingEnabled) {
      return 0;
    }

    return baseRecruitmentDuration;
  })();

  const maxUnits = isFreeUnitTrainingEnabled
    ? 1000
    : calculateMaxUnits(currentResources, individualUnitRecruitmentCost);

  const form = useForm({ defaultValues: { amount: 0 } });

  const { buildingId } = troopTrainingConfig!;
  const { register, handleSubmit, setValue, watch } = form;
  const amount = watch('amount');
  const duration = Math.trunc(total * individualUnitRecruitmentDuration);

  const formattedDuration = formatTime(duration * amount);

  const totalCost = individualUnitRecruitmentCost.map((cost) => cost * amount);

  const onSubmit: Parameters<typeof handleSubmit>[0] = ({ amount }) => {
    form.reset();

    createTroopTrainingEvent({
      batchId: window.crypto.randomUUID(),
      buildingId,
      amount,
      unitId,
      durationEffectId: durationEffect,
      cachesToClearImmediately: [[currentVillageCacheKey, currentVillage.slug]],
    });
  };

  if (errorBag.length > 0) {
    return (
      <section className="flex flex-col gap-2">
        <Text as="h3">{t('Train')}</Text>
        <ErrorBag errorBag={errorBag} />
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-2">
      <Text as="h3">{t('Train')}</Text>
      <div className="flex items-start gap-2 justify-start flex-wrap">
        <Resources
          availableResources={currentResources}
          resources={totalCost}
        />
        <div className="flex gap-1 items-center">
          <Icon
            className="size-5"
            type={durationEffect}
          />
          <span>{formattedDuration}</span>
        </div>
        <div className="flex gap-1 items-center">
          <Icon
            className="size-5"
            subIcon="negativeChange"
            type="unitWheatConsumption"
          />
          {unitWheatConsumption * amount}
        </div>
      </div>
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-2"
      >
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Slider
              min={0}
              max={maxUnits}
              value={[amount]}
              disabled={maxUnits === 0 || errorBag.length > 0}
              onValueChange={([val]) => setValue('amount', val)}
            />
            <div className="flex w-30">
              <Input
                type="number"
                min={0}
                max={maxUnits}
                {...register('amount', { valueAsNumber: true })}
                value={amount}
                disabled={maxUnits === 0 || errorBag.length > 0}
                onChange={(e) => setValue('amount', Number(e.target.value))}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="fit"
              className="px-1.5 py-1 h-full"
              disabled={maxUnits === 0 || errorBag.length > 0}
              onClick={() => setValue('amount', maxUnits)}
            >
              ({maxUnits})
            </Button>
          </div>
        </div>
        <Button
          size="fit"
          type="submit"
          disabled={maxUnits === 0 || amount === 0 || errorBag.length > 0}
        >
          {t('Train')}
        </Button>
      </form>
      <ErrorBag errorBag={errorBag} />
    </section>
  );
};

type UnitHealingProps = {
  woundedAmount: number;
};

export const UnitHealing = ({ woundedAmount }: UnitHealingProps) => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { unitId } = use(UnitCardContext);
  const { developerSettings } = useDeveloperSettings();
  const currentResources = use(CurrentVillageLiveResourcesSnapshotContext);
  const { buildingField } = use(BuildingFieldContext);
  const { total: hospitalTrainingDurationModifier } = useComputedEffect(
    'hospitalTrainingDuration',
  );
  const { createEvent: createTroopTrainingEvent } =
    useCreateEvent('troopTraining');

  const buildingId = buildingField!.buildingId as TroopTrainingBuildingId;
  const { baseRecruitmentCost, baseRecruitmentDuration } =
    getUnitDefinition(unitId);

  const { isFreeUnitTrainingEnabled, isInstantUnitTrainingEnabled } =
    developerSettings;

  const individualHealingCost = isFreeUnitTrainingEnabled
    ? [0, 0, 0, 0]
    : baseRecruitmentCost;

  const maxHealableByResources = isFreeUnitTrainingEnabled
    ? woundedAmount
    : calculateMaxUnits(currentResources, individualHealingCost);
  const maxHealable = Math.min(woundedAmount, maxHealableByResources);

  const form = useForm({ defaultValues: { amount: 0 } });
  const { register, handleSubmit, setValue, watch } = form;
  const amount = Math.min(watch('amount'), maxHealable);
  const perUnitHealingDuration = isInstantUnitTrainingEnabled
    ? 0
    : Math.ceil(
        hospitalTrainingDurationModifier * baseRecruitmentDuration * 0.5,
      );
  const totalCost = individualHealingCost.map((cost) => cost * amount);

  const onSubmit: Parameters<typeof handleSubmit>[0] = ({ amount }) => {
    if (amount <= 0) {
      return;
    }

    form.reset();

    createTroopTrainingEvent({
      batchId: window.crypto.randomUUID(),
      buildingId,
      amount,
      unitId,
      durationEffectId: 'hospitalTrainingDuration',
      cachesToClearImmediately: [
        [currentVillageCacheKey, currentVillage.slug],
        [woundedTroopsCacheKey, currentVillage.id],
      ],
    });
  };

  const buttonLabel = (() => {
    if (maxHealable === 0) {
      return t('Not enough resources');
    }

    if (amount === 0) {
      return t('Select the amount of units to heal');
    }

    return t('Heal {{count}} {{unit}}', {
      count: amount,
      unit: t(`UNITS.${unitId}.NAME`, { count: amount }),
    });
  })();

  return (
    <section className="flex flex-col gap-2">
      <Text as="h3">{t('Heal units')}</Text>
      <Text>
        {t('{{count}} wounded {{unit}} available', {
          count: woundedAmount,
          unit: t(`UNITS.${unitId}.NAME`, { count: woundedAmount }),
        })}
      </Text>
      <div className="flex items-start gap-2 justify-start flex-wrap">
        <Resources
          availableResources={currentResources}
          resources={totalCost}
        />
        <div className="flex gap-1 items-center">
          <Icon
            className="size-5"
            type="hospitalTrainingDuration"
          />
          {formatTime(perUnitHealingDuration * amount)}
        </div>
      </div>
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-2"
      >
        <div className="flex items-center gap-2">
          <Slider
            min={0}
            max={maxHealable}
            value={[amount]}
            disabled={maxHealable === 0}
            onValueChange={([value]) => setValue('amount', value)}
          />
          <div className="flex w-30">
            <Input
              type="number"
              min={0}
              max={maxHealable}
              {...register('amount', { valueAsNumber: true })}
              value={amount}
              disabled={maxHealable === 0}
              onChange={(e) => setValue('amount', Number(e.target.value))}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="fit"
            className="px-1.5 py-1 h-full"
            disabled={maxHealable === 0}
            onClick={() => setValue('amount', maxHealable)}
          >
            ({maxHealable})
          </Button>
        </div>
        <Button
          size="fit"
          type="submit"
          disabled={maxHealable === 0 || amount === 0}
        >
          {buttonLabel}
        </Button>
      </form>
    </section>
  );
};
