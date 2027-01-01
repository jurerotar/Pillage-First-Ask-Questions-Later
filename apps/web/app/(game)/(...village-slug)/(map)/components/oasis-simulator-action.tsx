import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { OasisTile } from '@pillage-first/types/models/tile';
import { useTileTroops } from 'app/(game)/(...village-slug)/(map)/hooks/use-tile-troops';
import { useVillageBuilding } from 'app/(game)/(...village-slug)/hooks/current-village/use-village-building';
import { buildOasisSimulatorUrl } from 'app/(game)/(...village-slug)/utils/combat-simulator-params';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';
import { DisabledTileAction } from './disabled-tile-action';

type OasisSimulatorActionProps = {
  tile: OasisTile;
};

export const OasisSimulatorAction = ({ tile }: OasisSimulatorActionProps) => {
  const { t } = useTranslation();
  const { tileTroops } = useTileTroops(tile.id);
  const rallyPoint = useVillageBuilding('RALLY_POINT', 1);

  return rallyPoint ? (
    <Link
      className={buttonVariants({ variant: 'textLink' })}
      to={buildOasisSimulatorUrl(rallyPoint.id, tileTroops)}
    >
      {t('Open in simulator')}
    </Link>
  ) : (
    <DisabledTileAction
      label={t('Open in simulator')}
      reasons={[t('Build a level 1 Rally Point to use the combat simulator.')]}
    />
  );
};
