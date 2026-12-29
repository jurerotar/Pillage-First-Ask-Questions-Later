import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { OasisTile } from '@pillage-first/types/models/tile';
import { useOccupiableOasisInRange } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/heros-mansion/hooks/use-occupiable-oasis-in-range';
import { useVillageBuilding } from 'app/(game)/(village-slug)/hooks/current-village/use-village-building';
import { useVillageTroops } from 'app/(game)/(village-slug)/hooks/use-village-troops';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';
import { DisabledTileAction } from './disabled-tile-action';

type OccupyOasisActionProps = {
  tile: OasisTile;
};

export const OccupyOasisAction = ({ tile }: OccupyOasisActionProps) => {
  const { t } = useTranslation();
  const { occupiableOasisInRange, freeSlots } = useOccupiableOasisInRange();
  const rallyPoint = useVillageBuilding('RALLY_POINT', 1);
  const { getDeployableTroops } = useVillageTroops();

  if (!occupiableOasisInRange.some(({ oasis }) => oasis.id === tile.id)) {
    return null;
  }

  const reasons: string[] = [];

  if (!rallyPoint) {
    reasons.push(t('Build a Rally Point to occupy an oasis.'));
  }

  if (!getDeployableTroops().some(({ unitId }) => unitId === 'HERO')) {
    reasons.push(t('Hero is not available'));
  }

  if (freeSlots < 1) {
    reasons.push(t('No free slots available'));
  }

  if (!rallyPoint || reasons.length > 0) {
    return (
      <DisabledTileAction
        label={t('Occupy oasis')}
        reasons={reasons}
      />
    );
  }

  const { x, y } = tile.coordinates;

  return (
    <Link
      className={buttonVariants({ variant: 'textLink', size: 'fit' })}
      to={`../village/${rallyPoint.id}?tab=send-troops&rally-point-send-troops-tab=occupy-oasis&x=${x}&y=${y}`}
    >
      {t('Occupy oasis')}
    </Link>
  );
};
