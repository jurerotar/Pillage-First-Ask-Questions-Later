import type { z } from 'zod';
import type {
  CatapultTarget,
  ScoutingTarget,
} from '@pillage-first/types/models/game-event';
import { getCatapultTargetCount } from '@pillage-first/utils/game/combat';
import type { attackRaidFormSchema, UnitSelection } from './schema';

export type AttackRaidFormValues = z.infer<typeof attackRaidFormSchema>;
export type BattleType = Extract<
  AttackRaidFormValues['type'],
  'troopMovementAttack' | 'troopMovementRaid'
>;

export type AllowedBattleTypes = readonly [BattleType, ...BattleType[]];

export const defaultBattleTypes: AllowedBattleTypes = ['troopMovementRaid'];

export type AttackRaidConfirmationOption =
  | { type: 'scoutingTarget' }
  | { type: 'catapultTargets'; targetCount: 1 | 2 }
  | { type: 'troopMovementAnimalCapture'; battleType: BattleType };

const getCatapultConfirmationOption = (
  units: UnitSelection[],
  rallyPointLevel: number,
): AttackRaidConfirmationOption | null => {
  let count = 0;

  for (const unit of units) {
    if (unit.tier === 'siege-catapult') {
      count += unit.selected;
    }
  }

  if (count === 0) {
    return null;
  }

  return {
    type: 'catapultTargets',
    targetCount: getCatapultTargetCount(rallyPointLevel, count),
  };
};

export const getConfirmationOption = (
  data: AttackRaidFormValues,
  {
    canCaptureAnimals,
    rallyPointLevel,
  }: { canCaptureAnimals: boolean; rallyPointLevel: number },
): AttackRaidConfirmationOption | null => {
  const selected = data.units.filter((unit) => unit.selected > 0);

  if (selected.length > 0 && selected.every((unit) => unit.tier === 'scout')) {
    return { type: 'scoutingTarget' };
  }

  if (
    data.type !== 'troopMovementAttack' &&
    data.type !== 'troopMovementRaid'
  ) {
    return null;
  }

  if (
    canCaptureAnimals &&
    selected.length === 1 &&
    selected[0].tier === 'hero'
  ) {
    return { type: 'troopMovementAnimalCapture', battleType: data.type };
  }

  return data.type === 'troopMovementAttack'
    ? getCatapultConfirmationOption(selected, rallyPointLevel)
    : null;
};

export const defaultScoutingTarget = 'defensiveStructures';

export const prepareConfirmation = (
  data: AttackRaidFormValues,
  option: AttackRaidConfirmationOption | null,
): AttackRaidFormValues => {
  if (option?.type === 'scoutingTarget') {
    return {
      units: data.units,
      target: data.target,
      type: 'troopMovementScouting',
      scoutingTarget: defaultScoutingTarget,
    };
  }

  if (
    data.type === 'troopMovementAttack' &&
    option?.type === 'catapultTargets'
  ) {
    return {
      ...data,
      catapultTargets: Array.from(
        { length: option.targetCount },
        () => 'random' as const,
      ),
    };
  }

  return data;
};

export const isConfirmationValid = (
  option: AttackRaidConfirmationOption | null,
  values: {
    type: AttackRaidFormValues['type'];
    scoutingTarget?: ScoutingTarget;
    catapultTargets?: CatapultTarget[];
  },
) => {
  switch (option?.type) {
    case 'scoutingTarget':
      return values.type === 'troopMovementScouting' && !!values.scoutingTarget;
    case 'catapultTargets':
      return (
        values.type === 'troopMovementAttack' &&
        (values.catapultTargets?.filter(Boolean).length ?? 0) >=
          option.targetCount
      );
    case 'troopMovementAnimalCapture':
      return values.type === option.battleType || values.type === option.type;
    default:
      return true;
  }
};
