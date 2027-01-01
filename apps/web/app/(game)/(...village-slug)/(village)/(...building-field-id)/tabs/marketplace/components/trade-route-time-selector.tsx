import { useId } from 'react';
import { useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { FormControl, FormField, FormItem } from 'app/components/ui/form';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'app/components/ui/select';
import type { MarketplaceTradeRouteFormValues } from '../utils/trade-route-form';

const INTERVAL_HOURS = Array.from({ length: 25 }, (_, hour) => hour);
const START_HOURS = INTERVAL_HOURS.slice(0, 24);
const MINUTE_OPTIONS = Array.from({ length: 12 }, (_, index) => index * 5);

type TradeRouteTimeSelectorProps = {
  type: 'start' | 'interval';
};

export const TradeRouteTimeSelector = ({
  type,
}: TradeRouteTimeSelectorProps) => {
  const { t } = useTranslation();
  const id = useId();
  const form = useFormContext<MarketplaceTradeRouteFormValues>();

  const isInterval = type === 'interval';
  const label = isInterval ? t('Repeat every') : t('Begin at');
  const hourField = isInterval ? 'intervalHours' : 'startHour';
  const minuteField = isInterval ? 'intervalMinutes' : 'startMinute';
  const hours = form.watch(hourField);
  const minutes = form.watch(minuteField);

  const fields = [
    {
      name: hourField,
      label: t('Hours'),
      options: isInterval ? INTERVAL_HOURS : START_HOURS,
    },
    { name: minuteField, label: t('Minutes'), options: MINUTE_OPTIONS },
  ] as const;

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={id}
        className="text-sm font-medium"
      >
        {label}
      </label>
      <Popover>
        <PopoverTrigger
          render={
            <Button
              id={id}
              type="button"
              variant="outline"
              className="bg-emerald-50/50 dark:bg-emerald-950/20"
            >
              {hours.toString().padStart(2, '0')}:
              {minutes.toString().padStart(2, '0')}
            </Button>
          }
        />
        <PopoverContent
          align="start"
          className="w-48 p-3"
          aria-label={label}
        >
          <div className="grid grid-cols-2 gap-3">
            {fields.map(({ name, label: fieldLabel, options }) => (
              <FormField
                key={name}
                control={form.control}
                name={name}
                render={({ field }) => (
                  <FormItem className="flex flex-col gap-2">
                    <label
                      htmlFor={`${id}-${name}`}
                      className="text-sm font-medium"
                    >
                      {fieldLabel}
                    </label>
                    <Select
                      value={field.value.toString()}
                      onValueChange={(value) =>
                        field.onChange(Number.parseInt(value, 10))
                      }
                    >
                      <FormControl>
                        <SelectTrigger id={`${id}-${name}`}>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {options.map((option) => (
                          <SelectItem
                            key={option}
                            value={option.toString()}
                          >
                            {option.toString().padStart(2, '0')}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />
            ))}
          </div>
          {isInterval &&
            (form.formState.errors.intervalHours ||
              form.formState.errors.intervalMinutes) && (
              <Text className="mt-2 text-sm text-destructive">
                {t('Enter a valid interval of at least 1 minute.')}
              </Text>
            )}
        </PopoverContent>
      </Popover>
    </div>
  );
};
