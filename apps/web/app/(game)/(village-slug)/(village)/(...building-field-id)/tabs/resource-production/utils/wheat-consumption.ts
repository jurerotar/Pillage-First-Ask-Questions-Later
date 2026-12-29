import { calculateTotalUnitWheatConsumption } from '@pillage-first/game-assets/utils/troops';
import type { Effect } from '@pillage-first/types/models/effect';
import type { TroopLike } from '@pillage-first/types/models/troop';

type StationedTroopLike = TroopLike & {
  tileId: number;
  sourceTileId: number;
};

export const sumNegativeBaseEffectsAsConsumption = (
  effects: Effect[],
): number => {
  let total = 0;

  for (const { value } of effects) {
    if (value < 0) {
      total -= value;
    }
  }

  return total;
};

export const sumTroopConsumptionEffects = (effects: Effect[]): number => {
  let total = 0;

  for (const { value } of effects) {
    total -= value;
  }

  return total;
};

const applyUnitWheatConsumptionModifier = (
  wheatConsumption: number,
  unitWheatConsumptionModifier: number,
): number => {
  return Math.trunc(wheatConsumption * unitWheatConsumptionModifier);
};

export const applyUnitWheatConsumptionModifierToTroopEffects = (
  effects: Effect[],
  unitWheatConsumptionModifier: number,
): Effect[] => {
  let totalConsumption = 0;

  for (const effect of effects) {
    totalConsumption += effect.value;
  }

  const modifiedTotalConsumption = applyUnitWheatConsumptionModifier(
    totalConsumption,
    unitWheatConsumptionModifier,
  );

  let assignedConsumption = 0;

  return effects.map((effect, index) => {
    const isLastEffect = index === effects.length - 1;
    const consumption = isLastEffect
      ? modifiedTotalConsumption - assignedConsumption
      : applyUnitWheatConsumptionModifier(
          effect.value,
          unitWheatConsumptionModifier,
        );

    assignedConsumption += consumption;

    return {
      ...effect,
      value: -consumption,
    };
  });
};

export const getReinforcementConsumption = (
  troops: StationedTroopLike[],
  currentVillageTileId: number,
  unitWheatConsumptionModifier: number,
): number => {
  const reinforcements = troops.filter(({ tileId, sourceTileId }) => {
    return (
      tileId === currentVillageTileId && sourceTileId !== currentVillageTileId
    );
  });

  const total = calculateTotalUnitWheatConsumption(reinforcements);

  return applyUnitWheatConsumptionModifier(total, unitWheatConsumptionModifier);
};

export const getOasisConsumption = (
  sentReinforcements: {
    targetType: 'village' | 'oasis';
    troops: TroopLike[];
  }[],
  unitWheatConsumptionModifier: number,
): number => {
  let total = 0;

  for (const sentReinforcement of sentReinforcements) {
    if (sentReinforcement.targetType !== 'oasis') {
      continue;
    }

    total += calculateTotalUnitWheatConsumption(sentReinforcement.troops);
  }

  return applyUnitWheatConsumptionModifier(total, unitWheatConsumptionModifier);
};
