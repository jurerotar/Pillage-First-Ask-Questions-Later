import { natureUnits } from '@pillage-first/game-assets/units';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import type { UnitId } from '@pillage-first/types/models/unit';

const NATURE_UNIT_IDS = new Set<UnitId>(natureUnits.map(({ id }) => id));

const DEFENDER_TRIBE_PARAM = 'defenderTribe';
const DEFENDER_TROOPS_PARAM = 'defenderTroops';

type OasisTroopCount = {
  unitId: UnitId;
  amount: number;
};

export type CombatSimulatorPrefill = {
  defenderTribe: 'nature';
  defenderTroops: ReadonlyMap<UnitId, number>;
};

const normalizeTroopCount = (amount: number): number => {
  if (!Number.isFinite(amount)) {
    return 0;
  }

  return Math.max(0, Math.trunc(amount));
};

export const buildOasisSimulatorUrl = (
  rallyPointFieldId: BuildingField['id'],
  troops: ReadonlyArray<OasisTroopCount>,
): string => {
  const params = new URLSearchParams({
    tab: 'simulator',
    [DEFENDER_TRIBE_PARAM]: 'nature',
  });

  const amountByUnitId = new Map<UnitId, number>();

  for (const { unitId, amount } of troops) {
    if (!NATURE_UNIT_IDS.has(unitId)) {
      continue;
    }

    const normalizedAmount = normalizeTroopCount(amount);

    if (normalizedAmount <= 0) {
      continue;
    }

    amountByUnitId.set(
      unitId,
      (amountByUnitId.get(unitId) ?? 0) + normalizedAmount,
    );
  }

  const encodedTroops: string[] = [];

  for (const [unitId, amount] of amountByUnitId) {
    encodedTroops.push(`${unitId}:${amount}`);
  }

  if (encodedTroops.length > 0) {
    params.set(DEFENDER_TROOPS_PARAM, encodedTroops.join(','));
  }

  return `../village/${rallyPointFieldId}?${params.toString()}`;
};

export const parseCombatSimulatorPrefill = (
  searchParams: URLSearchParams,
): CombatSimulatorPrefill | null => {
  if (searchParams.get(DEFENDER_TRIBE_PARAM) !== 'nature') {
    return null;
  }

  const defenderTroops = new Map<UnitId, number>();
  const rawTroops = searchParams.get(DEFENDER_TROOPS_PARAM);

  if (rawTroops) {
    for (const entry of rawTroops.split(',')) {
      const [rawUnitId, rawAmount] = entry.split(':');

      if (!rawUnitId || !rawAmount) {
        continue;
      }

      const unitId = rawUnitId as UnitId;

      if (!NATURE_UNIT_IDS.has(unitId)) {
        continue;
      }

      const amount = normalizeTroopCount(Number(rawAmount));

      if (amount <= 0) {
        continue;
      }

      defenderTroops.set(unitId, (defenderTroops.get(unitId) ?? 0) + amount);
    }
  }

  return {
    defenderTribe: 'nature',
    defenderTroops,
  };
};
