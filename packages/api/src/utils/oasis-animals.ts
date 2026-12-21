import { prngMulberry32 } from 'ts-seedrandom';
import { oasisTroopCombinations } from '@pillage-first/game-assets/oasis';
import type { Resource } from '@pillage-first/types/models/resource';
import type { Troop } from '@pillage-first/types/models/troop';
import { seededRandomIntFromInterval } from '@pillage-first/utils/random';

export const getOasisBaselineTroops = (
  seed: string,
  tileId: number,
  resource: Resource,
) => {
  const prng = prngMulberry32(`${seed}-${tileId}`);

  const troops: Troop[] = [];

  for (const [unitId, min, max] of oasisTroopCombinations.get(resource)!) {
    const amount = seededRandomIntFromInterval(prng, min, max);

    if (amount > 0) {
      troops.push({ unitId, amount, tileId, sourceTileId: tileId });
    }
  }

  return troops;
};
