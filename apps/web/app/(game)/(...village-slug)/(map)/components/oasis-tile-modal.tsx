import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type { OasisTile } from '@pillage-first/types/models/tile';
import {
  isOccupiableOasisTile,
  isOccupiedOasisTile,
} from '@pillage-first/utils/guards/map';
import { useOasisBonuses } from 'app/(game)/(...village-slug)/(map)/hooks/use-oasis-bonuses';
import { useTileTroops } from 'app/(game)/(...village-slug)/(map)/hooks/use-tile-troops';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import { DialogDescription, DialogHeader } from 'app/components/ui/dialog';
import { Skeleton } from 'app/components/ui/skeleton';
import { OasisSimulatorAction } from './oasis-simulator-action';
import { OccupyOasisAction } from './occupy-oasis-action';
import { TileActionsHeader } from './tile-actions-header';
import { TileModalPlayerInfo } from './tile-modal-player-info';
import type { TileModalActionsProps } from './tile-modal-props';
import { TroopAction } from './troop-action';

type OasisTileModalProps = {
  onCenterMap: TileModalActionsProps['onCenterMap'];
  tile: OasisTile;
  onAttackOrRaid: (tile: OasisTile) => void;
  onReinforceVillage: (tile: OasisTile) => void;
};

type OasisTileModalAnimalsProps = {
  tile: OasisTile;
};

const OasisTileModalAnimals = ({ tile }: OasisTileModalAnimalsProps) => {
  const { tileTroops } = useTileTroops(tile.id);
  return (
    <div className="flex flex-wrap gap-2 empty:hidden">
      {tileTroops.map(({ unitId, amount }) => (
        <span
          key={unitId}
          className="flex items-center gap-1 text-sm"
        >
          <Icon
            className="size-4"
            type={unitIdToUnitIconMapper(unitId)}
          />
          {amount}
        </span>
      ))}
    </div>
  );
};

const OasisTileModalAnimalsSkeleton = () => {
  return (
    <div className="flex flex-wrap gap-2">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton
          // biome-ignore lint/suspicious/noArrayIndexKey: It's a static loading placeholder.
          key={`animal-skeleton-${i}`}
          className="h-4 w-10 rounded-xs"
        />
      ))}
    </div>
  );
};

export const OasisTileModal = ({
  onCenterMap,
  tile,
  onAttackOrRaid,
  onReinforceVillage,
}: OasisTileModalProps) => {
  const { t } = useTranslation();
  const { oasisBonuses } = useOasisBonuses(tile.id);

  const isOccupiable = isOccupiableOasisTile(tile);
  const isOccupied = isOccupiedOasisTile(tile);
  const isOwnedByPlayer = isOccupied && tile.owner.id === PLAYER_ID;

  return (
    <DialogHeader>
      <DialogDescription>
        {!isOccupiable && (
          <span>
            {t('You cannot occupy wilderness or found a village here.')}
          </span>
        )}
        {isOccupiable && isOccupied && (
          <span>
            {tile.owner.id === PLAYER_ID
              ? t(
                  'This oasis is occupied by you and is producing resources for village {{villageName}}.',
                  {
                    villageName: tile.ownerVillage.name,
                  },
                )
              : t(
                  'This oasis is occupied by another player. You can raid it, but doing so may trigger retaliations.',
                )}
          </span>
        )}
        {isOccupiable && !isOccupied && (
          <span>
            {t(
              'This is an occupiable oasis. You can occupy this oasis by upgrading {{herosMansion}} to levels 10, 15 or 20.',
              {
                herosMansion: t('BUILDINGS.HEROS_MANSION.NAME'),
              },
            )}
          </span>
        )}
      </DialogDescription>
      {isOccupiable && (
        <div className="flex justify-start gap-2 items-center">
          {oasisBonuses.map(({ resource, bonus }) => (
            <span
              key={resource}
              className="flex items-center gap-1"
            >
              <Icon
                className="size-4"
                type={resource}
              />
              <span>{bonus}%</span>
            </span>
          ))}
        </div>
      )}
      {!isOccupied && (
        <Suspense fallback={<OasisTileModalAnimalsSkeleton />}>
          <OasisTileModalAnimals tile={tile} />
        </Suspense>
      )}
      {isOccupied && <TileModalPlayerInfo tile={tile} />}
      <div className="flex flex-col gap-2">
        <TileActionsHeader
          tile={tile}
          onCenterMap={onCenterMap}
        />
        {isOccupiable && !isOccupied && (
          <Suspense fallback={null}>
            <OasisSimulatorAction tile={tile} />
          </Suspense>
        )}
        {isOccupiable &&
          (isOwnedByPlayer ? (
            <TroopAction
              label={t('Reinforce oasis')}
              onClick={() => onReinforceVillage(tile)}
            />
          ) : (
            <>
              <Suspense fallback={<Skeleton className="h-6 w-24" />}>
                <OccupyOasisAction tile={tile} />
              </Suspense>
              <TroopAction
                offensive
                label={t('Send troops')}
                onClick={() => onAttackOrRaid(tile)}
              />
            </>
          ))}
      </div>
    </DialogHeader>
  );
};
