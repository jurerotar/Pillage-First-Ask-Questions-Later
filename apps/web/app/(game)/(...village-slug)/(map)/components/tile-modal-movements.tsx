import { useTranslation } from 'react-i18next';
import { isOffensiveTroopMovementType } from '@pillage-first/utils/guards/event';
import { Countdown } from 'app/(game)/(...village-slug)/components/countdown';
import { useTileTroopMovements } from 'app/(game)/(...village-slug)/hooks/troops/use-tile-troop-movements';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Pagination } from 'app/components/ui/pagination';
import { useIntl } from 'app/hooks/use-intl';
import { usePagination } from 'app/hooks/use-pagination';
import type { TileModalProps } from './tile-modal-props';

export const TileModalMovements = ({ tile }: TileModalProps) => {
  const { t } = useTranslation();
  const intl = useIntl();
  const { troopMovements: movements } = useTileTroopMovements(tile.id);
  const pagination = usePagination(movements, 5);

  const labels = {
    troopMovementReinforcements: t('Reinforcements'),
    troopMovementRelocation: t('Troop relocation'),
    troopMovementReturn: t('Returning troops'),
    troopMovementFindNewVillage: t('Settlers'),
    troopMovementAttack: t('Attack'),
    troopMovementRaid: t('Raid'),
    troopMovementScouting: t('Scouting'),
    troopMovementAnimalCapture: t('Capture animals'),
    troopMovementOasisOccupation: t('Oasis occupation'),
  };

  if (movements.length === 0) {
    return <Text>{t('No troop movements involving this tile.')}</Text>;
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex max-h-[min(20rem,50dvh)] flex-col divide-y divide-border overflow-y-auto overscroll-contain">
        {pagination.currentPageItems.map((movement) => {
          const isIncoming = movement.targetTileId === tile.id;
          const isOffensive = isOffensiveTroopMovementType(movement.type);
          const icon =
            movement.type === 'troopMovementFindNewVillage'
              ? 'findNewVillage'
              : isOffensive
                ? isIncoming
                  ? 'offensiveMovementIncoming'
                  : 'offensiveMovementOutgoing'
                : isIncoming
                  ? 'deploymentIncoming'
                  : 'deploymentOutgoing';

          return (
            <li
              key={movement.id}
              className="flex shrink-0 items-center gap-2 py-2 text-sm"
            >
              <Icon
                type={icon}
                className="size-4 shrink-0"
                shouldShowTooltip={false}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Text className="font-medium">{labels[movement.type]}</Text>
                <Text className="text-muted-foreground">
                  {movement.originName} ({movement.originCoordinates.x}|
                  {movement.originCoordinates.y}){' → '}
                  {movement.targetName} ({movement.targetCoordinates.x}|
                  {movement.targetCoordinates.y})
                </Text>
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 tabular-nums">
                  <span>
                    {t('Arrives in')} <Countdown endsAt={movement.resolvesAt} />
                  </span>
                  <time
                    dateTime={new Date(movement.resolvesAt).toISOString()}
                    className="text-muted-foreground"
                  >
                    {intl.dateTime.format(movement.resolvesAt)}
                  </time>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {pagination.pageCount > 1 && (
        <div className="flex justify-end">
          <Pagination {...pagination} />
        </div>
      )}
    </div>
  );
};
