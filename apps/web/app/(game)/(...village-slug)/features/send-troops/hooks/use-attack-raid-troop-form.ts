import { useMemo } from 'react';
import type { DefaultValues } from 'react-hook-form';
import { ANIMAL_CAGE_ITEM_ID } from '@pillage-first/game-assets/utils/hunters-lodge';
import type { Tile } from '@pillage-first/types/models/tile';
import { getCatapultTargetBuildingIds } from '@pillage-first/utils/game/combat';
import { useVillageBuilding } from 'app/(game)/(...village-slug)/hooks/current-village/use-village-building';
import { useHeroLoadout } from 'app/(game)/(...village-slug)/hooks/hero/use-hero-loadout';
import { useMap } from 'app/(game)/(...village-slug)/hooks/use-map';
import { useTribe } from 'app/(game)/(...village-slug)/hooks/use-tribe';
import { useServer } from 'app/(game)/hooks/use-server';
import {
  type AttackRaidFormValues,
  type BattleType,
  getConfirmationOption,
  isConfirmationValid,
  prepareConfirmation,
} from '../utils/attack-raid-form';
import { attackRaidFormSchema, type UnitSelection } from '../utils/schema';
import { createTroopFormTargetFromTileId } from '../utils/troop-form';
import { useTroopMovementForm } from './use-troop-movement-form';

type UseAttackRaidTroopFormOptions = {
  type: BattleType;
  targetTileId?: Tile['id'];
  onSuccess?: () => void;
};

export const disabledAttackRaidUnitTiers = [
  'siege-ram',
  'administration',
] as const satisfies UnitSelection['tier'][];

export const useAttackRaidTroopForm = ({
  type,
  targetTileId,
  onSuccess,
}: UseAttackRaidTroopFormOptions) => {
  const tribe = useTribe();
  const { mapSize } = useServer();
  const { map } = useMap();
  const { heroLoadout } = useHeroLoadout();
  const hasEquippedCages = heroLoadout.some(({ slot, itemId, amount }) => {
    return (
      slot === 'consumable' && itemId === ANIMAL_CAGE_ITEM_ID && amount > 0
    );
  });

  const rallyPointLevel = useVillageBuilding('RALLY_POINT')?.level ?? 0;

  const getOption = (data: AttackRaidFormValues) => {
    const tile = map[data.target.tileId - 1];

    return getConfirmationOption(data, {
      rallyPointLevel,
      canCaptureAnimals:
        hasEquippedCages && tile?.type === 'oasis' && tile.owner === null,
    });
  };

  const defaultValues = useMemo<DefaultValues<AttackRaidFormValues>>(() => {
    const target = createTroopFormTargetFromTileId(targetTileId, mapSize);

    if (target.tileId === undefined) {
      return { type };
    }

    return {
      type,
      target,
    };
  }, [type, mapSize, targetTileId]);

  const troopMovementForm = useTroopMovementForm<AttackRaidFormValues>({
    schema: attackRaidFormSchema,
    formOptions: {
      defaultValues,
    },
    getMission: (data) =>
      data.type === 'troopMovementScouting'
        ? { type: data.type, scoutingTarget: data.scoutingTarget }
        : { type: data.type },
    prepareConfirmation: (data) => prepareConfirmation(data, getOption(data)),
    canConfirm: (data): boolean =>
      isConfirmationValid(confirmationOption, data),
    onSuccess,
  });

  const { form, formData } = troopMovementForm;
  const targetTribe = formData
    ? map[formData.target.tileId - 1]?.owner?.tribe
    : undefined;

  const catapultTargetBuildingIds = useMemo(
    () => getCatapultTargetBuildingIds(rallyPointLevel, targetTribe),
    [rallyPointLevel, targetTribe],
  );

  const confirmationOption = formData ? getOption(formData) : null;
  const [eventType, scoutingTarget, catapultTargets] = form.watch([
    'type',
    'scoutingTarget',
    'catapultTargets',
  ]);

  const isConfirmDisabled =
    troopMovementForm.isConfirming ||
    !isConfirmationValid(confirmationOption, {
      type: eventType,
      scoutingTarget,
      catapultTargets,
    });

  return {
    ...troopMovementForm,
    catapultTargetBuildingIds,
    confirmationOption,
    disabledUnitTiers: [...disabledAttackRaidUnitTiers],
    isConfirmDisabled,
    tribe,
  };
};
