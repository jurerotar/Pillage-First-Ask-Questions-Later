import { useTranslation } from 'react-i18next';
import type { OccupiedOccupiableTile } from '@pillage-first/types/models/tile';
import { SendResourcesModal } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/components/send-resources-modal';
import { TileDialogHeader } from './tile-dialog-header';

export type MapSendResourcesAction = {
  tile: OccupiedOccupiableTile;
};

type MapSendResourcesModalProps = {
  action: MapSendResourcesAction | null;
  isOpen: boolean;
  onClose: () => void;
};

export const MapSendResourcesModal = ({
  action,
  isOpen,
  onClose,
}: MapSendResourcesModalProps) => {
  const { t } = useTranslation();

  if (!action) {
    return null;
  }

  const { tile } = action;

  return (
    <SendResourcesModal
      key={tile.id}
      isOpen={isOpen}
      onClose={onClose}
      header={
        <TileDialogHeader
          tile={tile}
          actionTitle={t('Send resources')}
        />
      }
      initialTargetVillage={{
        id: tile.ownerVillage.id,
        tileId: tile.id,
        coordinates: tile.coordinates,
        name: tile.ownerVillage.name,
      }}
      isTargetVillageSelectorDisabled
    />
  );
};
