import { use } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  calculateMaxUnits,
  getUnitDefinition,
} from '@pillage-first/game-assets/utils/units';
import { defaultTroopTrainingDurationEffect } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/troop-training-building-config';
import { UnitCardContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-card';
import { useUnitRecruitmentErrorBag } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/hooks/use-unit-recruitment-error-bag';
import { ErrorBag } from 'app/(game)/(...village-slug)/components/error-bag';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useComputedEffect } from 'app/(game)/(...village-slug)/hooks/use-computed-effect';
import { useCreateEvent } from 'app/(game)/(...village-slug)/hooks/use-create-event';
import { useDeveloperSettings } from 'app/(game)/(...village-slug)/hooks/use-developer-settings';
import { CurrentVillageLiveResourcesSnapshotContext } from 'app/(game)/(...village-slug)/providers/current-village-live-resources-context';
import { currentVillageCacheKey } from 'app/(game)/constants/query-keys';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Input } from 'app/components/ui/input';
import { Slider } from 'app/components/ui/slider';
import { formatTime } from 'app/utils/time';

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

  const onSubmit = ({ amount }: { amount: number }) => {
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
