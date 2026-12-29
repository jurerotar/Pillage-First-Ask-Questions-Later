import { useTranslation } from 'react-i18next';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import { disabledAttackRaidUnitTiers } from 'app/(game)/(...village-slug)/features/send-troops/hooks/use-attack-raid-troop-form';
import { useMeetsBuildingRequirements } from 'app/(game)/(...village-slug)/hooks/current-village/use-village-building';
import { useVillageTroops } from 'app/(game)/(...village-slug)/hooks/troops/use-village-troops';
import { Button } from 'app/components/ui/button';
import { DisabledTileAction } from './disabled-tile-action';

type TroopActionProps = {
  onClick: () => void;
  label: string;
  offensive?: boolean;
};

export const TroopAction = ({
  onClick,
  label,
  offensive,
}: TroopActionProps) => {
  const { t } = useTranslation();
  const hasRallyPoint = useMeetsBuildingRequirements([['RALLY_POINT', 1]]);
  const { getDeployableTroops } = useVillageTroops();

  const reasons: string[] = [];

  if (!hasRallyPoint) {
    reasons.push(t('Build a Rally Point to send troops.'));
  }

  const hasAvailableTroops = getDeployableTroops().some(
    ({ unitId, amount }) => {
      if (amount <= 0) {
        return false;
      }

      return (
        !offensive ||
        !disabledAttackRaidUnitTiers.some(
          (tier) => tier === getUnitDefinition(unitId).tier,
        )
      );
    },
  );

  if (!hasAvailableTroops) {
    reasons.push(t('No troops are available for this action.'));
  }

  if (reasons.length) {
    return (
      <DisabledTileAction
        label={label}
        reasons={reasons}
      />
    );
  }

  return (
    <Button
      variant="textLink"
      onClick={onClick}
    >
      {label}
    </Button>
  );
};
