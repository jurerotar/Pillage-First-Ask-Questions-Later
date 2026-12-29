import { use } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  calculateMaxUnits,
  getUnitDefinition,
} from '@pillage-first/game-assets/utils/units';
import type { TroopTrainingBuildingId } from '@pillage-first/types/models/building';
import { BuildingFieldContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import { UnitCardContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-card';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useComputedEffect } from 'app/(game)/(...village-slug)/hooks/use-computed-effect';
import { useCreateEvent } from 'app/(game)/(...village-slug)/hooks/use-create-event';
import { useDeveloperSettings } from 'app/(game)/(...village-slug)/hooks/use-developer-settings';
import { CurrentVillageLiveResourcesSnapshotContext } from 'app/(game)/(...village-slug)/providers/current-village-live-resources-context';
import {
  currentVillageCacheKey,
  woundedTroopsCacheKey,
} from 'app/(game)/constants/query-keys';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Input } from 'app/components/ui/input';
import { Slider } from 'app/components/ui/slider';
import { formatTime } from 'app/utils/time';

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

  const onSubmit = ({ amount }: { amount: number }) => {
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
