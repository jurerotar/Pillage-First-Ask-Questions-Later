import { prngMulberry32 } from 'ts-seedrandom';
import type { Server } from '@pillage-first/types/models/server';
import type { Tribe } from '@pillage-first/types/models/tribe';
import type { TroopAmounts } from '@pillage-first/types/models/troop';
import { seededRandomIntFromInterval } from '@pillage-first/utils/random';
import {
  BASELINE_TROOP_MULTIPLIER,
  npcUnitCompositionByTribeAndSize,
} from '../npc-troops';
import { getVillageSize } from './get-village-size';
import { getUnitDefinition, getUnitWheatUpkeep } from './units';

export const createNpcTroopGenerator = (server: Server) => {
  const prng = prngMulberry32(server.seed);
  const utilizationPrng = prngMulberry32(`${server.seed}:utilization`);

  return (tribe: Tribe, x: number, y: number, availableWheat: number) => {
    const villageSize = getVillageSize(server.configuration.mapSize, x, y);

    const unitCompositionByTribe = npcUnitCompositionByTribeAndSize.get(tribe)!;
    const unitCompositionBySize = unitCompositionByTribe.get(villageSize)!;

    const garrison = [];
    let upkeep = 0;

    for (const [unitId, min, max] of unitCompositionBySize) {
      const scaledMin = Math.max(
        1,
        Math.floor(min * BASELINE_TROOP_MULTIPLIER),
      );
      const scaledMax = Math.max(
        scaledMin,
        Math.floor(max * BASELINE_TROOP_MULTIPLIER),
      );
      const amount = seededRandomIntFromInterval(prng, scaledMin, scaledMax);

      const cost = getUnitWheatUpkeep(getUnitDefinition(unitId));
      garrison.push({ unitId, amount, cost });
      upkeep += amount * cost;
    }

    const available = Math.max(0, availableWheat);
    const maxBudget = Math.floor(available * 0.95);
    const budget =
      villageSize === 'xxs'
        ? Math.min(upkeep, Math.floor(available))
        : seededRandomIntFromInterval(
            utilizationPrng,
            Math.min(Math.ceil(available * 0.85), maxBudget),
            maxBudget,
          );

    let remaining = budget;

    for (const unit of garrison) {
      unit.amount = Math.floor((unit.amount * budget) / upkeep);
      remaining -= unit.amount * unit.cost;
    }

    // Every composition starts with one-wheat infantry. Use it for rounding leftovers.
    if (villageSize !== 'xxs') {
      garrison[0].amount += Math.floor(remaining / garrison[0].cost);
    }

    const troops: TroopAmounts = {};
    let wheatUpkeep = 0;
    for (const { unitId, amount, cost } of garrison) {
      if (amount > 0) {
        troops[unitId] = amount;
        wheatUpkeep += amount * cost;
      }
    }

    return { troops, wheatUpkeep };
  };
};
