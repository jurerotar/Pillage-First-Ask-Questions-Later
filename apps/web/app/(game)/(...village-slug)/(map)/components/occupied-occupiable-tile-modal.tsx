import { useTranslation } from 'react-i18next';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type { OccupiedOccupiableTile } from '@pillage-first/types/models/tile';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { DialogDescription, DialogHeader } from 'app/components/ui/dialog';
import { EnterVillageAction } from './enter-village-action';
import { SendResourcesAction } from './send-resources-action';
import { TileActionsHeader } from './tile-actions-header';
import { TileModalPlayerInfo } from './tile-modal-player-info';
import type { TileModalActionsProps } from './tile-modal-props';
import { TileModalResources } from './tile-modal-resources';
import { TroopAction } from './troop-action';

type OccupiedOccupiableTileModalProps = {
  tile: OccupiedOccupiableTile;
} & Pick<
  TileModalActionsProps,
  'onCenterMap' | 'onAttackOrRaid' | 'onReinforceVillage' | 'onSendResources'
>;

export const OccupiedOccupiableTileModal = ({
  onCenterMap,
  tile,
  onAttackOrRaid,
  onReinforceVillage,
  onSendResources,
}: OccupiedOccupiableTileModalProps) => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();

  const { owner, ownerVillage } = tile;
  const { id: playerId } = owner;
  const { slug: villageSlug } = ownerVillage;

  const isOwnedByPlayer = playerId === PLAYER_ID;
  const isCurrentVillage = tile.id === currentVillage.tileId;

  return (
    <>
      <DialogHeader>
        <TileModalResources tile={tile} />
        <DialogDescription>
          {isOwnedByPlayer
            ? t('This is your village.')
            : t(
                'This village belongs to another player. Attacking or raiding it may provoke retaliation.',
              )}
        </DialogDescription>
      </DialogHeader>
      <TileModalPlayerInfo tile={tile} />
      <div className="flex flex-col gap-2">
        <TileActionsHeader
          tile={tile}
          onCenterMap={onCenterMap}
        />
        {isOwnedByPlayer && villageSlug !== null && (
          <EnterVillageAction villageSlug={villageSlug} />
        )}
        {!isOwnedByPlayer && (
          <TroopAction
            offensive
            label={t('Send troops')}
            onClick={() => onAttackOrRaid(tile)}
          />
        )}
        {isOwnedByPlayer && !isCurrentVillage && (
          <>
            <TroopAction
              label={t('Reinforce village')}
              onClick={() => onReinforceVillage(tile)}
            />
            <SendResourcesAction
              tile={tile}
              onSendResources={onSendResources}
            />
          </>
        )}
      </div>
    </>
  );
};
