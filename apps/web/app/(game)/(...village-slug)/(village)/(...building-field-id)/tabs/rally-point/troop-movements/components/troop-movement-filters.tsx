import { useTranslation } from 'react-i18next';
import { LuListFilter } from 'react-icons/lu';
import {
  type TroopMovementCategory,
  type TroopMovementStatsItemDto,
  troopMovementCategorySchema,
} from '@pillage-first/types/dtos/troop-movement';
import { SectionContent } from 'app/(game)/(...village-slug)/components/building-layout';
import { icons } from 'app/components/icons/icons';
import { Text } from 'app/components/text';
import { Badge } from 'app/components/ui/badge';
import { Button } from 'app/components/ui/button';
import { Checkbox } from 'app/components/ui/checkbox';
import { Label } from 'app/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';

type TroopMovementFiltersProps = {
  stats: ReadonlyMap<TroopMovementCategory, TroopMovementStatsItemDto>;
  troopMovementFilters: TroopMovementCategory[];
  onChange: (filters: TroopMovementCategory[]) => void;
};

export const TroopMovementFilters = ({
  stats,
  troopMovementFilters,
  onChange,
}: TroopMovementFiltersProps) => {
  const { t } = useTranslation();
  const activeFilters = new Set(troopMovementFilters);

  const updateFilter = (filter: TroopMovementCategory, isChecked: boolean) => {
    onChange(
      troopMovementCategorySchema.options.filter((value) =>
        value === filter ? isChecked : activeFilters.has(value),
      ),
    );
  };

  return (
    <SectionContent>
      <Text className="font-semibold">{t('Filter troop movements')}</Text>
      <Popover>
        <PopoverTrigger
          render={
            <Button
              aria-label={t('Troop movement filters')}
              className="w-fit"
              size="sm"
              variant="outline"
            >
              <LuListFilter className="size-4" />
              {t('Troop movement filters')}
              <Badge variant="secondary">{troopMovementFilters.length}</Badge>
            </Button>
          }
        />
        <PopoverContent
          align="start"
          className="w-96 max-w-[calc(100vw-2rem)] p-3"
        >
          <div className="grid gap-1">
            {troopMovementCategorySchema.options.map((filter) => {
              const Icon = icons[filter];
              const id = `troop-movement-filter-${filter}`;

              return (
                <div
                  className="flex items-center gap-2 rounded-sm px-1 py-1 text-sm hover:bg-accent"
                  key={filter}
                >
                  <Checkbox
                    id={id}
                    checked={activeFilters.has(filter)}
                    onCheckedChange={(checked) => updateFilter(filter, checked)}
                  />
                  <Label
                    className="min-w-0 flex-1 cursor-pointer gap-2"
                    htmlFor={id}
                  >
                    <span className="flex-1 leading-snug">
                      {t(`ICONS.${filter}`)}
                    </span>
                    <Badge
                      variant="secondary"
                      className="tabular-nums"
                    >
                      {stats.get(filter)?.count ?? 0}
                    </Badge>
                    <span className="text-muted-foreground grayscale">
                      <Icon className="size-4" />
                    </span>
                  </Label>
                </div>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
    </SectionContent>
  );
};
