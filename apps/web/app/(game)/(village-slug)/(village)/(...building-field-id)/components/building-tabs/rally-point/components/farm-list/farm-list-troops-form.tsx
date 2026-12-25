import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getUnitsByTribe } from '@pillage-first/game-assets/utils/units';
import {
  getTroopAmount,
  type TroopAmounts,
} from '@pillage-first/types/models/troop';
import type { UnitId } from '@pillage-first/types/models/unit';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import { Button } from 'app/components/ui/button';
import { Input } from 'app/components/ui/input';

type FarmListTroopsFormProps = {
  initialTroops: TroopAmounts;
  submitLabel: string;
  isSubmitDisabled: boolean;
  onSubmit: (troops: TroopAmounts) => void;
  secondaryAction?: ReactNode;
};

export const FarmListTroopsForm = ({
  initialTroops,
  submitLabel,
  isSubmitDisabled,
  onSubmit,
  secondaryAction,
}: FarmListTroopsFormProps) => {
  const { t } = useTranslation();
  const formId = useId();
  const tribe = useTribe();
  const [troops, setTroops] = useState<TroopAmounts>(initialTroops);

  const onAmountChange = (unitId: UnitId, value: number) => {
    setTroops(({ [unitId]: _previousAmount, ...otherTroops }) => {
      const amount = Math.trunc(value);
      return amount > 0 ? { ...otherTroops, [unitId]: amount } : otherTroops;
    });
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(troops);
      }}
    >
      <div className="grid grid-cols-3 gap-x-3 gap-y-2 sm:grid-cols-5">
        {getUnitsByTribe(tribe).map(({ id, tier }) => (
          <div
            key={id}
            className="flex items-center gap-1"
          >
            <label htmlFor={`${formId}-${id}`}>
              <Icon
                type={unitIdToUnitIconMapper(id)}
                className="size-5"
              />
              <span className="sr-only">{t(`UNITS.${id}.NAME`)}</span>
            </label>
            <Input
              id={`${formId}-${id}`}
              type="number"
              min={0}
              placeholder="0"
              className="px-1"
              hideSpinner
              // Scouts can't raid.
              disabled={tier === 'scout'}
              value={troops[id] ?? ''}
              onChange={(event) =>
                onAmountChange(id, event.target.valueAsNumber)
              }
            />
          </div>
        ))}
      </div>
      <div className="flex justify-between gap-2">
        {secondaryAction}
        <Button
          type="submit"
          size="fit"
          className="ml-auto"
          disabled={isSubmitDisabled || getTroopAmount(troops) === 0}
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
};
