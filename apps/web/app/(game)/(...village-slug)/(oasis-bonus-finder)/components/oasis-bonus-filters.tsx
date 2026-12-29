import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { parseResourcesFromRFC } from '@pillage-first/utils/map';
import type { OasisBonusFinder } from 'app/(game)/(...village-slug)/(oasis-bonus-finder)/hooks/use-oasis-bonus-finder';
import {
  NO_OASIS_BONUS_KEY,
  oasisBonuses,
  RFCFieldValues,
  splitOasisBonus,
} from 'app/(game)/(...village-slug)/(oasis-bonus-finder)/utils/oasis-bonus';
import { SectionContent } from 'app/(game)/(...village-slug)/components/building-layout';
import { OasisSearchOrigin } from 'app/(game)/(...village-slug)/components/oasis-search-origin';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';
import { Icon } from 'app/components/icon';
import { Button } from 'app/components/ui/button';
import { Checkbox } from 'app/components/ui/checkbox';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from 'app/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'app/components/ui/select';

const useOasisBonusItems = () => {
  const { t } = useTranslation();

  return [
    { value: NO_OASIS_BONUS_KEY, label: t('Any oasis bonus') },
    ...oasisBonuses.map((oasisBonus) => {
      const [
        firstBonusValue,
        firstBonusResource,
        secondBonusValue,
        secondBonusResource,
      ] = splitOasisBonus(oasisBonus);

      return {
        value: oasisBonus,
        label: (
          <span className="inline-flex items-center gap-2">
            <span>{`${firstBonusValue}%`}</span>
            <Icon
              className="size-4"
              type={firstBonusResource}
            />
            {secondBonusValue && secondBonusResource && (
              <>
                <span>{`${secondBonusValue}%`}</span>
                <Icon
                  className="size-4"
                  type={secondBonusResource}
                />
              </>
            )}
          </span>
        ),
      };
    }),
  ];
};

type OasisBonusSelectContentProps = {
  items: ReturnType<typeof useOasisBonusItems>;
};

const OasisBonusSelectContent = ({ items }: OasisBonusSelectContentProps) => (
  <SelectContent>
    {items.map(({ value, label }) => (
      <SelectItem
        key={value}
        value={value}
      >
        {label}
      </SelectItem>
    ))}
  </SelectContent>
);

type OasisBonusFiltersProps = Pick<
  OasisBonusFinder,
  'form' | 'halfSize' | 'onSubmit' | 'isFetching'
>;

export const OasisBonusFilters = ({
  form,
  halfSize,
  onSubmit,
  isFetching,
}: OasisBonusFiltersProps) => {
  const { t } = useTranslation();
  const [, setSearchParams] = useSearchParams();
  const oasisBonusItems = useOasisBonusItems();

  const bonusFields = [
    {
      name: 'firstOasisBonus',
      param: 'first-bonus',
      label: t('First oasis bonus'),
    },
    {
      name: 'secondOasisBonus',
      param: 'second-bonus',
      label: t('Second oasis bonus'),
    },
    {
      name: 'thirdOasisBonus',
      param: 'third-bonus',
      label: t('Third oasis bonus'),
    },
  ] as const;
  const occupancyFields = [
    {
      name: 'showOccupiedTiles',
      param: 'show-occupied-tiles',
      label: t('Show occupied tiles'),
    },
    {
      name: 'onlyUseUnoccupiedOases',
      param: 'only-unoccupied-oases',
      label: t('Only take unoccupied oasis into account'),
    },
  ] as const;

  const setFilter = (param: string, value: string) => {
    setSearchParams(
      (prev) => {
        prev.set(param, value);
        return prev;
      },
      { replace: true },
    );
  };

  return (
    <SectionContent>
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex gap-4 flex-col"
        >
          <div className="flex flex-col md:flex-row gap-4">
            <OasisSearchOrigin halfSize={halfSize} />
            <FormField
              control={form.control}
              name="resourceFieldComposition"
              render={({ field }) => (
                <FormItem className="flex flex-col gap-2">
                  <FormLabel>{t('Resource field composition')}</FormLabel>
                  <Select
                    onValueChange={(v) => {
                      field.onChange(v);
                      setFilter('rfc', v);
                    }}
                    defaultValue={field.value}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue
                          placeholder={t('Select resource composition')}
                        />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {RFCFieldValues.map((rfc) => {
                        if (rfc === 'any-cropper') {
                          return (
                            <SelectItem
                              key={rfc}
                              value={rfc}
                            >
                              <Icon
                                className="size-4"
                                type="wheat"
                              />
                              <span>{t('Any cropper')}</span>
                            </SelectItem>
                          );
                        }

                        const resources = parseResourcesFromRFC(rfc);

                        return (
                          <SelectItem
                            key={rfc}
                            value={rfc}
                          >
                            <Resources
                              iconClassName="size-4"
                              resources={resources}
                            />
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-2 md:flex gap-4 md:w-full *:flex *:flex-1 *:flex-col">
            {bonusFields.map(({ name, param, label }) => (
              <FormField
                key={name}
                control={form.control}
                name={name}
                render={({ field }) => (
                  <FormItem className="flex flex-col gap-2">
                    <FormLabel>{label}</FormLabel>
                    <Select
                      items={oasisBonusItems}
                      onValueChange={(v) => {
                        field.onChange(v);
                        setFilter(param, v);
                      }}
                      defaultValue={field.value}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <OasisBonusSelectContent items={oasisBonusItems} />
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ))}
          </div>
          <div className="flex flex-col gap-3">
            {occupancyFields.map(({ name, param, label }) => (
              <FormField
                key={name}
                control={form.control}
                name={name}
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-2">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(checked) => {
                          field.onChange(checked);
                          setFilter(param, checked.toString());
                        }}
                      />
                    </FormControl>
                    <FormLabel>{label}</FormLabel>
                  </FormItem>
                )}
              />
            ))}
          </div>
          <div className="flex md:justify-end">
            <Button
              size="fit"
              disabled={isFetching}
              type="submit"
            >
              {t('Search')}
            </Button>
          </div>
        </form>
      </Form>
    </SectionContent>
  );
};
