import { use } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  ANIMAL_CAGE_BASE_DURATION,
  ANIMAL_CAGE_COST,
} from '@pillage-first/game-assets/utils/hunters-lodge';
import {
  TRAPPER_CAGE_BASE_DURATION,
  TRAPPER_CAGE_COST,
} from '@pillage-first/game-assets/utils/trapper';
import { calculateMaxUnits } from '@pillage-first/game-assets/utils/units';
import { ErrorBag } from 'app/(game)/(...village-slug)/components/error-bag';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useResourceAvailability } from 'app/(game)/(...village-slug)/hooks/current-village/use-has-enough-resources';
import { useCreateEvent } from 'app/(game)/(...village-slug)/hooks/use-create-event';
import { useDeveloperSettings } from 'app/(game)/(...village-slug)/hooks/use-developer-settings';
import { useServer } from 'app/(game)/(...village-slug)/hooks/use-server';
import { CurrentVillageLiveResourcesSnapshotContext } from 'app/(game)/(...village-slug)/providers/current-village-live-resources-context';
import { currentVillageCacheKey } from 'app/(game)/constants/query-keys';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Input } from 'app/components/ui/input';
import { Slider } from 'app/components/ui/slider';
import { formatTime } from 'app/utils/time';

type CageConstructionFormProps =
  | { type: 'animalCageProduction' }
  | { type: 'trapperCageProduction'; remainingCapacity: number };

export const CageConstructionForm = (props: CageConstructionFormProps) => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { createEvent } = useCreateEvent(props.type);
  const currentResources = use(CurrentVillageLiveResourcesSnapshotContext);
  const { serverSpeed } = useServer();
  const { developerSettings } = useDeveloperSettings();
  const { isFreeUnitTrainingEnabled, isInstantUnitTrainingEnabled } =
    developerSettings;

  const form = useForm({ defaultValues: { amount: 0 } });
  const { register, handleSubmit, setValue, watch } = form;
  const amount = watch('amount');

  const isTrapper = props.type === 'trapperCageProduction';
  const remainingCapacity = isTrapper ? props.remainingCapacity : undefined;
  const cageCost = isTrapper ? TRAPPER_CAGE_COST : ANIMAL_CAGE_COST;
  const baseDuration = isTrapper
    ? TRAPPER_CAGE_BASE_DURATION
    : ANIMAL_CAGE_BASE_DURATION;

  const individualCageCost = isFreeUnitTrainingEnabled
    ? [0, 0, 0, 0]
    : cageCost;
  const maxCages = isFreeUnitTrainingEnabled
    ? (remainingCapacity ?? 1000)
    : Math.min(
        remainingCapacity ?? Number.POSITIVE_INFINITY,
        calculateMaxUnits(currentResources, individualCageCost),
      );
  const totalCost = individualCageCost.map((cost) => cost * amount);
  const { errorBag } = useResourceAvailability(totalCost);
  const durationPerCage = isInstantUnitTrainingEnabled
    ? 0
    : baseDuration / serverSpeed;
  const totalDuration = durationPerCage * amount;

  const onSubmit = ({ amount }: { amount: number }) => {
    form.reset();

    createEvent({
      amount,
      batchId: globalThis.crypto.randomUUID(),
      cachesToClearImmediately: isTrapper
        ? [[currentVillageCacheKey, currentVillage.slug]]
        : [[currentVillageCacheKey]],
    });
  };

  const buttonLabel = (() => {
    if (remainingCapacity === 0) {
      return t('Trapper cage capacity reached');
    }

    if (errorBag.length > 0 || maxCages === 0) {
      return t('Not enough resources');
    }

    if (amount === 0) {
      return isTrapper
        ? t('Select the amount of Trapper cages to build')
        : t('Select the amount of animal cages to build');
    }

    if (isTrapper) {
      return t('Build {{count}} Trapper cages', { count: amount });
    }

    return t('Build {{count}} {{item}}', {
      count: amount,
      item: t('ITEMS.ANIMAL_CAGE.NAME', { count: amount }),
    });
  })();

  return (
    <>
      <section className="flex flex-col gap-2">
        <Text as="h3">{t('Cost and production duration')}</Text>
        <div className="flex gap-2 items-start justify-start flex-wrap">
          <Resources
            availableResources={currentResources}
            resources={individualCageCost}
          />
          <div className="flex gap-1 items-center">
            <Icon
              className="size-5"
              type="trapperCapacity"
            />
            {formatTime(durationPerCage)}
          </div>
        </div>
      </section>
      <section
        className={
          isTrapper
            ? 'pt-2 flex flex-col gap-2 border-t border-border'
            : 'flex flex-col gap-2'
        }
      >
        <Text as="h3">{t('Build cages')}</Text>
        <div className="flex items-start gap-2 justify-start flex-wrap">
          <Resources
            availableResources={currentResources}
            resources={totalCost}
          />
          <div className="flex gap-1 items-center">
            <Icon
              className="size-5"
              type="trapperCapacity"
            />
            {formatTime(totalDuration)}
          </div>
        </div>
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex flex-col gap-2"
        >
          <div className="flex items-center gap-2">
            <Slider
              min={0}
              max={maxCages}
              value={[amount]}
              disabled={maxCages === 0}
              onValueChange={([val]) => setValue('amount', val)}
            />
            <div className="flex w-30">
              <Input
                type="number"
                min={0}
                max={maxCages}
                {...register('amount', { valueAsNumber: true })}
                value={amount}
                disabled={maxCages === 0}
                onChange={(e) => setValue('amount', Number(e.target.value))}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="fit"
              className="px-1.5 py-1 h-full"
              disabled={maxCages === 0}
              onClick={() => setValue('amount', maxCages)}
            >
              ({maxCages})
            </Button>
          </div>
          <Button
            size="fit"
            type="submit"
            disabled={maxCages === 0 || amount === 0 || amount > maxCages}
          >
            {buttonLabel}
          </Button>
        </form>
        <ErrorBag errorBag={errorBag} />
      </section>
    </>
  );
};
