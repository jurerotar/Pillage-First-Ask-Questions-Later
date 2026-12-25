import { useMemo } from 'react';
import type { DefaultValues } from 'react-hook-form';
import type { z } from 'zod';
import { ANIMAL_CAGE_ITEM_ID } from '@pillage-first/game-assets/utils/hunters-lodge';
import type { Tile } from '@pillage-first/types/models/tile';
import { useHeroLoadout } from 'app/(game)/(village-slug)/hooks/use-hero-loadout';
import { useMap } from 'app/(game)/(village-slug)/hooks/use-map';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { attackRaidFormSchema, type UnitSelection } from '../utils/schema';
import { createTroopFormTargetFromTileId } from '../utils/troop-form';
import {
  type CatapultTargetsConfirmationOption,
  getDefaultCatapultTargets,
  hasRequiredCatapultTargetData,
  useCatapultTargets,
} from './use-catapult-targets';
import { useTroopMovementForm } from './use-troop-movement-form';

type AttackRaidFormValues = z.infer<typeof attackRaidFormSchema>;

type TroopMovementAction = AttackRaidFormValues['action'];

type UseAttackRaidTroopFormOptions = {
  action?: TroopMovementAction;
  targetTileId?: Tile['id'];
  onSuccess?: () => void;
};

export const disabledAttackRaidUnitTiers = [
  'siege-ram',
  'administration',
] as const satisfies UnitSelection['tier'][];

export type AttackRaidConfirmationOption =
  | {
      type: 'scoutingTarget';
    }
  | CatapultTargetsConfirmationOption
  | {
      type: 'heroOasisAnimalAction';
    };

type ConfirmationFields = Pick<
  AttackRaidFormValues,
  'scoutingTarget' | 'catapultTargets' | 'heroOasisAnimalAction'
>;

const hasRequiredConfirmationOptionData = (
  data: ConfirmationFields,
  option: AttackRaidConfirmationOption,
) => {
  if (option.type === 'scoutingTarget') {
    return data.scoutingTarget !== undefined;
  }

  if (option.type === 'catapultTargets') {
    return hasRequiredCatapultTargetData(data, option);
  }

  return data.heroOasisAnimalAction !== undefined;
};

const getConfirmationDefaults = (
  option: AttackRaidConfirmationOption | null,
): ConfirmationFields => ({
  scoutingTarget:
    option?.type === 'scoutingTarget' ? 'defensiveStructures' : undefined,
  catapultTargets:
    option?.type === 'catapultTargets'
      ? getDefaultCatapultTargets(option)
      : undefined,
  heroOasisAnimalAction:
    option?.type === 'heroOasisAnimalAction' ? 'battle' : undefined,
});

export const useAttackRaidTroopForm = ({
  action = 'attack',
  targetTileId,
  onSuccess,
}: UseAttackRaidTroopFormOptions = {}) => {
  const tribe = useTribe();
  const { mapSize } = useServer();
  const { map } = useMap();
  const { heroLoadout } = useHeroLoadout();
  const hasEquippedCages = heroLoadout.some(({ slot, itemId, amount }) => {
    return (
      slot === 'consumable' && itemId === ANIMAL_CAGE_ITEM_ID && amount > 0
    );
  });

  const defaultValues = useMemo<DefaultValues<AttackRaidFormValues>>(() => {
    const target = createTroopFormTargetFromTileId(targetTileId, mapSize);

    if (target.tileId === undefined) {
      return { action };
    }

    return {
      action,
      target,
    };
  }, [action, mapSize, targetTileId]);

  const troopMovementForm = useTroopMovementForm<AttackRaidFormValues>({
    schema: attackRaidFormSchema,
    formOptions: {
      defaultValues,
    },
    getMovementValidationType: (data) => {
      return data.action === 'attack' ? 'attack' : 'raid';
    },
    getEventType: (data) => {
      return data.action === 'attack'
        ? 'troopMovementAttack'
        : 'troopMovementRaid';
    },
    canConfirm: (data) => {
      const option = getConfirmationOption(data);
      return !option || hasRequiredConfirmationOptionData(data, option);
    },
    onSuccess,
  });

  const { form, formData } = troopMovementForm;
  const targetTile = formData ? map[formData.target.tileId - 1] : undefined;
  const { catapultTargetBuildingIds, getCatapultConfirmationOption } =
    useCatapultTargets(targetTile?.owner?.tribe);

  const getConfirmationOption = (
    data: AttackRaidFormValues,
  ): AttackRaidConfirmationOption | null => {
    const selectedUnits = data.units.filter(({ selected }) => selected > 0);

    if (
      selectedUnits.length > 0 &&
      selectedUnits.every(({ tier }) => tier === 'scout')
    ) {
      return { type: 'scoutingTarget' };
    }

    const tile = map[data.target.tileId - 1];

    if (
      selectedUnits.length === 1 &&
      selectedUnits[0].tier === 'hero' &&
      hasEquippedCages &&
      tile?.type === 'oasis' &&
      tile.owner === null
    ) {
      return { type: 'heroOasisAnimalAction' };
    }

    return getCatapultConfirmationOption(data.action, selectedUnits);
  };

  const onFormSubmit = async (data: AttackRaidFormValues) => {
    const defaults = getConfirmationDefaults(getConfirmationOption(data));

    form.setValue('scoutingTarget', defaults.scoutingTarget);
    form.setValue('catapultTargets', defaults.catapultTargets);
    form.setValue('heroOasisAnimalAction', defaults.heroOasisAnimalAction);

    await troopMovementForm.onFormSubmit({ ...data, ...defaults });
  };

  const confirmationOption = formData ? getConfirmationOption(formData) : null;
  const [scoutingTarget, catapultTargets, heroOasisAnimalAction] = form.watch([
    'scoutingTarget',
    'catapultTargets',
    'heroOasisAnimalAction',
  ]);
  const isConfirmDisabled =
    !!confirmationOption &&
    !hasRequiredConfirmationOptionData(
      { scoutingTarget, catapultTargets, heroOasisAnimalAction },
      confirmationOption,
    );

  return {
    ...troopMovementForm,
    catapultTargetBuildingIds,
    confirmationOption,
    disabledUnitTiers: [...disabledAttackRaidUnitTiers],
    isConfirmDisabled,
    onFormSubmit,
    tribe,
  };
};
