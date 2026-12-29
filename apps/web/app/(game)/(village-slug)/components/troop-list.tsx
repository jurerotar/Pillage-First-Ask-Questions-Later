import { Suspense, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { GiRallyTheTroops } from 'react-icons/gi';
import { Tooltip } from 'react-tooltip';
import { sortTroopsByUnitOrder } from '@pillage-first/game-assets/utils/troops';
import type { Troop } from '@pillage-first/types/models/troop';
import { partition } from '@pillage-first/utils/array';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useMediaQuery } from 'app/(game)/(village-slug)/hooks/dom/use-media-query';
import { useGameLayoutState } from 'app/(game)/(village-slug)/hooks/use-game-layout-state';
import { useVillageTroops } from 'app/(game)/(village-slug)/hooks/use-village-troops';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import { Text } from 'app/components/text';
import { useIntl } from 'app/hooks/use-intl';

const TroopListContent = () => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { villageTroops } = useVillageTroops();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
  const tooltipId = useId();
  const tooltipKey = isWiderThanLg ? 'wider-than-lg' : 'not-wider-than-lg';

  const currentVillagePlayerTroops = sortTroopsByUnitOrder(
    villageTroops.filter(({ tileId }) => tileId === currentVillage.tileId),
  );

  const [ownTroops, reinforcements] = partition<Troop>(
    currentVillagePlayerTroops,
    ({ tileId, sourceTileId }) => tileId === sourceTileId,
  );

  return (
    <aside className="fixed right-safe [view-transition-name:troop-list] bottom-[calc(max(var(--twsa-inset-bottom),2rem)+4.5rem)] lg:bottom-14 flex lg:flex-col gap-1 bg-background/80 p-1 shadow-xs border-border rounded-r-none rounded-xs transition-[background-color,border-color,bottom,color,right]">
      <div
        data-tooltip-id={tooltipId}
        className="flex flex-col relative cursor-pointer transition-colors"
      >
        <GiRallyTheTroops className="text-2xl lg:text-3xl text-muted-foreground bg-background p-2 box-content border border-border rounded-xs transition-colors" />
      </div>

      <Tooltip
        key={tooltipKey}
        id={tooltipId}
        className="z-20! rounded-xs! px-2! py-1! bg-background! text-foreground! border border-border transition-colors"
        classNameArrow="border-r border-b border-border transition-colors"
        clickable
        place="top-start"
        {...(isWiderThanLg && {
          isOpen: true,
        })}
      >
        <div className="flex flex-col gap-2 max-h-[min(24rem,50dvh)] overflow-y-auto scrollbar-hidden">
          <div className="flex flex-col gap-1">
            <Text as="h3">{t('Own troops')}</Text>
            {ownTroops.length === 0 && (
              <Text>{t('There are currently no troops in this village')}</Text>
            )}
            <ul className="flex flex-col items-end gap-2">
              {ownTroops.map((troop) => (
                <li
                  className="flex items-center gap-1 w-full text-right"
                  key={troop.unitId}
                >
                  <Icon
                    type={unitIdToUnitIconMapper(troop.unitId)}
                    className="text-base size-4 lg:size-6"
                  />

                  <Text>
                    {formatNumber(troop.amount)}{' '}
                    {t(`UNITS.${troop.unitId}.NAME`, {
                      count: troop.amount,
                    })}
                  </Text>
                </li>
              ))}
            </ul>
          </div>
          {reinforcements.length > 0 && (
            <div className="flex flex-col gap-1">
              <Text as="h3">{t('Reinforcements')}</Text>
              <ul className="flex flex-col items-end gap-2">
                {reinforcements.map((troop) => (
                  <li
                    className="flex items-center gap-1 w-full text-right"
                    key={troop.unitId}
                  >
                    <Icon
                      type={unitIdToUnitIconMapper(troop.unitId)}
                      className="text-base size-4 lg:size-6"
                    />

                    <Text>
                      {formatNumber(troop.amount)}{' '}
                      {t(`UNITS.${troop.unitId}.NAME`, {
                        count: troop.amount,
                      })}
                    </Text>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Tooltip>
    </aside>
  );
};

export const TroopList = () => {
  const { shouldShowSidebars } = useGameLayoutState();

  if (!shouldShowSidebars) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <TroopListContent />
    </Suspense>
  );
};
