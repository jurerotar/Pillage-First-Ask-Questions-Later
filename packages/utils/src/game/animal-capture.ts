import type { TroopAmounts } from '@pillage-first/types/models/troop';
import {
  type NatureUnitId,
  natureUnitIdSchema,
} from '@pillage-first/types/models/unit';

export const getCapturedAnimals = (troops: TroopAmounts) => {
  return natureUnitIdSchema.options.flatMap((unitId) => {
    const amount = troops[unitId];
    return amount ? [{ unitId, amount }] : [];
  });
};

type OasisAnimal = {
  unit: NatureUnitId;
  amount: number;
};

export const resolveAnimalCapture = (
  animals: readonly OasisAnimal[],
  cages: number,
) => {
  const captured: Partial<Record<NatureUnitId, number>> = {};
  let remaining = cages;
  let available = animals.filter(({ amount }) => amount > 0);

  // Take one of each kind in unit order. Batch complete passes until a kind runs out.
  while (remaining > 0 && available.length > 0) {
    const passes = Math.max(1, Math.floor(remaining / available.length));

    for (const { unit, amount } of available) {
      const taken = captured[unit] ?? 0;
      const count = Math.min(amount - taken, passes, remaining);

      if (!count) {
        break;
      }

      captured[unit] = taken + count;
      remaining -= count;
    }

    available = available.filter(
      ({ unit, amount }) => captured[unit] !== amount,
    );
  }

  return { animals: captured, remaining, cleared: available.length === 0 };
};
