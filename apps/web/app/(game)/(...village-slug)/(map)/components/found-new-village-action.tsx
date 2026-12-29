import { useTranslation } from 'react-i18next';
import { getSettlerUnitIdByTribe } from '@pillage-first/game-assets/utils/units';
import type { OccupiableTile } from '@pillage-first/types/models/tile';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useMeetsBuildingRequirements } from 'app/(game)/(...village-slug)/hooks/current-village/use-village-building';
import { useVillageTroopMovements } from 'app/(game)/(...village-slug)/hooks/troops/use-village-troop-movements';
import { useVillageTroops } from 'app/(game)/(...village-slug)/hooks/troops/use-village-troops';
import { useTribe } from 'app/(game)/(...village-slug)/hooks/use-tribe';
import { Button } from 'app/components/ui/button';
import { DisabledTileAction } from './disabled-tile-action';

type FoundNewVillageActionProps = {
  tile: OccupiableTile;
  onFoundNewVillage: (tile: OccupiableTile) => void;
};

export const FoundNewVillageAction = ({
  tile,
  onFoundNewVillage,
}: FoundNewVillageActionProps) => {
  const { t } = useTranslation();
  const { troopMovements } = useVillageTroopMovements();
  const tribe = useTribe();
  const { villageTroops } = useVillageTroops();
  const { currentVillage } = useCurrentVillage();

  const hasRallyPoint = useMeetsBuildingRequirements([['RALLY_POINT', 1]]);

  const hasOngoingVillageFindEventOnThisTile = troopMovements.some(
    (movement) =>
      movement.type === 'troopMovementFindNewVillage' &&
      movement.targetTileId === tile.id,
  );

  const reasons: string[] = [];
  if (hasOngoingVillageFindEventOnThisTile) {
    reasons.push(t('Settlers are already on route to this location'));
  }

  if (!hasRallyPoint) {
    reasons.push(
      t(
        'You need a Rally Point of level 1 or higher before you can found a new village',
      ),
    );
  }

  const settlerUnitId = getSettlerUnitIdByTribe(tribe);

  const hasAtLeast3Settlers = villageTroops.some(
    ({ unitId, amount, sourceTileId }) => {
      return (
        unitId === settlerUnitId &&
        sourceTileId === currentVillage.tileId &&
        amount >= 3
      );
    },
  );

  if (!hasAtLeast3Settlers) {
    reasons.push(
      t('You need at least 3 settlers before you can found a new village'),
    );
  }

  if (reasons.length) {
    return (
      <DisabledTileAction
        label={t('Found new village')}
        reasons={reasons}
      />
    );
  }

  return (
    <Button
      variant="textLink"
      onClick={() => onFoundNewVillage(tile)}
    >
      {t('Found new village')}
    </Button>
  );
};
