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

  for (const [unitId, min, max, spawnChance] of oasisTroopCombinations.get(
    resource,
  )!) {
    if (spawnChance < 1 && prng() >= spawnChance) {
      continue;
    }

    const amount = seededRandomIntFromInterval(prng, min, max);

    troops.push({ unitId, amount, tileId, sourceTileId: tileId });
  }

  return troops;
};
