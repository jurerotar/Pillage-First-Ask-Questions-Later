import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { UnitCardContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-card';
import { useVillageUnitCount } from 'app/(game)/(...village-slug)/hooks/troops/use-village-unit-count';
import { Text } from 'app/components/text';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { useIntl } from 'app/hooks/use-intl';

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
