import { prngMulberry32 } from 'ts-seedrandom';
import type { z } from 'zod';
import { oasisTroopCombinations } from '@pillage-first/game-assets/oasis';
import type { Resource } from '@pillage-first/types/models/resource';
import {
  type TroopAmounts,
  troopEntries,
} from '@pillage-first/types/models/troop';
import { seededRandomIntFromInterval } from '@pillage-first/utils/random';
import type { oasisPopulationRowSchema } from '../http/controllers/schemas/oasis-schemas';

export const getOasisBaselineTroops = (
  seed: string,
  tileId: number,
  resource: Resource,
) => {
  const prng = prngMulberry32(`${seed}-${tileId}`);

  const troops: TroopAmounts = {};

  for (const [unitId, min, max, spawnChance] of oasisTroopCombinations.get(
    resource,
  )!) {
    if (spawnChance < 1 && prng() >= spawnChance) {
      continue;
    }

    const amount = seededRandomIntFromInterval(prng, min, max);

    troops[unitId] = amount;
  }

  return troops;
};

export const getOasisRepopulationTroops = (
  seed: string,
  tileId: number,
  { resource, clearCount }: z.infer<typeof oasisPopulationRowSchema>,
) => {
  const troops = getOasisBaselineTroops(seed, tileId, resource);
  const multiplier = 1 + 0.1 * clearCount ** 0.8;

  for (const [unitId, amount] of troopEntries(troops)) {
    troops[unitId] = Math.round(amount * multiplier);
  }

  return troops;
};
