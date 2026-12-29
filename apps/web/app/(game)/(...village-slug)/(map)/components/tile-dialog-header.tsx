import { useTranslation } from 'react-i18next';
import type {
  OasisTile,
  OccupiableTile,
  OccupiedOccupiableTile,
} from '@pillage-first/types/models/tile';
import {
  isOasisTile,
  isOccupiableOasisTile,
  isOccupiedOasisTile,
  isOccupiedOccupiableTile,
} from '@pillage-first/utils/guards/map';
import {
  calculateDistanceBetweenPoints,
  roundToNDecimalPoints,
} from '@pillage-first/utils/math';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';

type TileDialogHeaderProps = {
  actionTitle?: string;
  tile: OasisTile | OccupiableTile | OccupiedOccupiableTile;
};

export const TileDialogHeader = ({
  tile,
  actionTitle,
}: TileDialogHeaderProps) => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();

  const title = (() => {
    if (isOasisTile(tile)) {
      if (!isOccupiableOasisTile(tile)) {
        return t('Wilderness');
      }
      return isOccupiedOasisTile(tile)
        ? t('Occupied oasis')
        : t('Unoccupied oasis');
    }
    return isOccupiedOccupiableTile(tile)
      ? tile.ownerVillage.name
      : t('Abandoned valley');
  })();

  const distance = roundToNDecimalPoints(
    calculateDistanceBetweenPoints(
      currentVillage.coordinates,
      tile.coordinates,
    ),
  );
  const { x, y } = tile.coordinates;

  const location = `(${x}|${y}) - ${t('{{count}} fields', { count: distance })}`;

  return (
    <DialogHeader className="pr-6">
      <DialogTitle>{actionTitle ?? title}</DialogTitle>
      {actionTitle ? (
        <DialogDescription>
          {title} - {location}
        </DialogDescription>
      ) : (
        <span className="text-xs text-gray-500">{location}</span>
      )}
    </DialogHeader>
  );
};
