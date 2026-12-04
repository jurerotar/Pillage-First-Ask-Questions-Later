import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { LuHouse } from 'react-icons/lu';
import type { BuildingId } from '@pillage-first/types/models/building';
import type { CatapultTarget } from '@pillage-first/types/models/game-event';
import { Icon } from 'app/components/icon';
import type { IconType } from 'app/components/icons/icons';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'app/components/ui/select';

const buildingIcons: Partial<Record<BuildingId, IconType>> = {
  WOODCUTTER: 'wood',
  SAWMILL: 'wood',
  CLAY_PIT: 'clay',
  BRICKYARD: 'clay',
  IRON_MINE: 'iron',
  IRON_FOUNDRY: 'iron',
  WHEAT_FIELD: 'wheat',
  GRAIN_MILL: 'wheat',
  BAKERY: 'wheat',
  GRANARY: 'granaryCapacity',
  GREAT_GRANARY: 'granaryCapacity',
  WAREHOUSE: 'warehouseCapacity',
  GREAT_WAREHOUSE: 'warehouseCapacity',
  MARKETPLACE: 'merchantAmount',
  RALLY_POINT: 'revealedIncomingTroopsAmount',
  STONEMASON: 'buildingDurability',
  TRAPPER: 'trapperCapacity',
};

type CatapultTargetSelectProps = Omit<
  ComponentProps<typeof SelectTrigger>,
  'value' | 'onChange'
> & {
  buildingIds: readonly BuildingId[];
  excludedTarget?: CatapultTarget | '';
  allowEmpty?: boolean;
  value?: CatapultTarget | '';
  onValueChange: (value: CatapultTarget | '') => void;
};

export const CatapultTargetSelect = ({
  buildingIds,
  excludedTarget,
  allowEmpty,
  value,
  onValueChange,
  ...triggerProps
}: CatapultTargetSelectProps) => {
  const { t } = useTranslation();

  return (
    <Select<CatapultTarget | ''>
      value={value}
      onValueChange={onValueChange}
    >
      <SelectTrigger {...triggerProps}>
        <SelectValue placeholder={t('Select building')} />
      </SelectTrigger>
      <SelectContent>
        {allowEmpty && (
          <SelectItem value="">{t('No second target')}</SelectItem>
        )}
        <SelectItem value="random">{t('Random')}</SelectItem>
        {buildingIds.map((id) => {
          const icon = buildingIcons[id];

          return (
            <SelectItem
              key={id}
              value={id}
              disabled={excludedTarget === id}
            >
              {icon ? (
                <Icon
                  type={icon}
                  className="size-4 shrink-0"
                  aria-hidden="true"
                  shouldShowTooltip={false}
                />
              ) : (
                <LuHouse
                  className="size-4 shrink-0"
                  aria-hidden="true"
                />
              )}
              <span className="truncate">{t(`BUILDINGS.${id}.NAME`)}</span>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
};
