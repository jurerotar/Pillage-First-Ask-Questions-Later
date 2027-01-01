import { useTranslation } from 'react-i18next';
import type { OccupiableTile } from '@pillage-first/types/models/tile';
import { DialogDescription, DialogHeader } from 'app/components/ui/dialog';
import { FoundNewVillageAction } from './found-new-village-action';
import { TileActionsHeader } from './tile-actions-header';
import type { TileModalActionsProps } from './tile-modal-props';
import { TileModalResources } from './tile-modal-resources';

type OccupiableTileModalProps = {
  tile: OccupiableTile;
} & Pick<TileModalActionsProps, 'onFoundNewVillage' | 'onCenterMap'>;

export const OccupiableTileModal = ({
  onCenterMap,
  tile,
  onFoundNewVillage,
}: OccupiableTileModalProps) => {
  const { t } = useTranslation();

  return (
    <>
      <DialogHeader>
        <TileModalResources tile={tile} />
        <DialogDescription>
          {t(
            'To found a village here, send 3 settlers from a village with a level 1 Rally Point or higher.',
          )}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-2">
        <TileActionsHeader
          tile={tile}
          onCenterMap={onCenterMap}
        />
        <FoundNewVillageAction
          tile={tile}
          onFoundNewVillage={onFoundNewVillage}
        />
      </div>
    </>
  );
};
