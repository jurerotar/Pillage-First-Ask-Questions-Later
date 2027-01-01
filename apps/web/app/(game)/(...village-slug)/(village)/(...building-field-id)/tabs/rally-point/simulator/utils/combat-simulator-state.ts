import {
  getUnitsByTribe,
  getUnitsByTribeWithHero,
} from '@pillage-first/game-assets/utils/units';
import type { CombatTroop } from '@pillage-first/types/models/combat';
import type { PlayableTribe, Tribe } from '@pillage-first/types/models/tribe';
import type { UnitId } from '@pillage-first/types/models/unit';
import { parseCombatSimulatorPrefill } from 'app/(game)/(...village-slug)/utils/combat-simulator-params';
import type {
  CombatSimulatorFormDefender,
  CombatSimulatorFormParticipant,
  CombatSimulatorFormReinforcement,
  CombatSimulatorFormState,
  CombatSimulatorHeroFormValues,
  CombatSimulatorHeroItemSlot,
} from './combat-simulator-form';
import { getHeroAmount, setHeroAmount } from './combat-simulator-form';

const DEFAULT_HERO_STATS = {
  hp: 100,
  strength: 0,
  attackBonus: 0,
  defenceBonus: 0,
  mounted: false,
  itemIdsBySlot: {},
} satisfies CombatSimulatorHeroFormValues;

const heroItemSlots = new Set<CombatSimulatorHeroItemSlot>([
  'right-hand',
  'left-hand',
  'torso',
]);

export const createEmptyTroops = (
  tribe: Tribe,
  includeHero = true,
): CombatTroop[] => {
  const units = includeHero
    ? getUnitsByTribeWithHero(tribe)
    : getUnitsByTribe(tribe);

  return units.map(({ id }) => ({
    unitId: id,
    amount: 0,
    smithyImprovementLevel: 0,
  }));
};

export const clampInteger = (value: number, min: number, max: number) => {
  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.max(min, Math.min(max, Math.trunc(value)));
};

export const normalizeTroops = (troops: CombatTroop[]): CombatTroop[] => {
  return troops.map((troop) => ({
    ...troop,
    amount: clampInteger(troop.amount, 0, Number.MAX_SAFE_INTEGER),
    smithyImprovementLevel: clampInteger(troop.smithyImprovementLevel, 0, 20),
  }));
};

export const normalizeHeroStats = (
  heroStats: CombatSimulatorHeroFormValues,
): CombatSimulatorHeroFormValues => {
  const itemIdsBySlot = Object.fromEntries(
    Object.entries(heroStats.itemIdsBySlot).filter(([slot, itemId]) => {
      return heroItemSlots.has(slot as CombatSimulatorHeroItemSlot) && itemId;
    }),
  ) as CombatSimulatorHeroFormValues['itemIdsBySlot'];

  return {
    ...heroStats,
    hp: clampInteger(heroStats.hp, 1, 100),
    strength: clampInteger(heroStats.strength, 0, 100),
    attackBonus: clampInteger(heroStats.attackBonus, 0, 100),
    defenceBonus: clampInteger(heroStats.defenceBonus, 0, 100),
    itemIdsBySlot,
  };
};

export const setTroopSmithyImprovementLevel = (
  troops: CombatTroop[],
  unitId: UnitId,
  smithyImprovementLevel: number,
): CombatTroop[] => {
  return troops.map((troop) => {
    if (troop.unitId === unitId) {
      return {
        ...troop,
        smithyImprovementLevel: clampInteger(smithyImprovementLevel, 0, 20),
      };
    }

    return troop;
  });
};

export const removeHeroTroop = (troops: CombatTroop[]) => {
  return troops.filter((troop) => troop.unitId !== 'HERO');
};

const createParticipant = <TVillage>(
  tribe: Tribe,
  village: TVillage,
): CombatSimulatorFormParticipant<TVillage> => {
  return {
    tribe,
    troops: createEmptyTroops(tribe),
    heroStats: { ...DEFAULT_HERO_STATS },
    village,
  };
};

export const createReinforcement = (
  id: string,
  tribe: Tribe,
): CombatSimulatorFormReinforcement => {
  return {
    id,
    tribe,
    troops: createEmptyTroops(tribe, false),
    heroStats: { ...DEFAULT_HERO_STATS },
    village: undefined,
  };
};

export const createAttacker = (tribe: Tribe) => {
  return createParticipant(tribe, { breweryLevel: 0 });
};

export const createDefender = (
  tribe: Tribe,
  reinforcements: CombatSimulatorFormReinforcement[] = [],
): CombatSimulatorFormDefender => {
  return {
    ...createParticipant(tribe, {
      wallLevel: 0,
      residenceLevel: 0,
      stonemasonLevel: 0,
      trapCount: 0,
    }),
    reinforcements,
  };
};

export const createInitialCombatSimulatorState = (
  initialTribe: Tribe,
  searchParams: URLSearchParams,
): CombatSimulatorFormState => {
  const prefill = parseCombatSimulatorPrefill(searchParams);
  const defender = createDefender(prefill?.defenderTribe ?? initialTribe);

  if (prefill) {
    for (const troop of defender.troops) {
      troop.amount = prefill.defenderTroops.get(troop.unitId) ?? 0;
    }
  }

  return {
    combatMode: 'raid',
    playerRole: 'attacker',
    catapultTargetIds: ['random', null],
    attacker: createAttacker(initialTribe),
    defender,
  };
};

export const swapPlayerRole = (
  prevState: CombatSimulatorFormState,
): CombatSimulatorFormState => {
  if (
    prevState.playerRole === 'attacker' &&
    prevState.defender.tribe === 'nature'
  ) {
    return prevState;
  }

  if (prevState.playerRole === 'attacker') {
    const heroAmount = getHeroAmount(prevState.attacker.troops);

    return {
      ...prevState,
      playerRole: 'defender',
      attacker: {
        ...prevState.attacker,
        troops: setHeroAmount(prevState.attacker.troops, 0),
        heroStats: { ...DEFAULT_HERO_STATS },
      },
      defender: {
        ...prevState.defender,
        troops: setHeroAmount(prevState.defender.troops, heroAmount),
        heroStats: prevState.attacker.heroStats,
      },
    };
  }

  const heroAmount = getHeroAmount(prevState.defender.troops);

  return {
    ...prevState,
    playerRole: 'attacker',
    attacker: {
      ...prevState.attacker,
      troops: setHeroAmount(prevState.attacker.troops, heroAmount),
      heroStats: prevState.defender.heroStats,
    },
    defender: {
      ...prevState.defender,
      troops: setHeroAmount(prevState.defender.troops, 0),
      heroStats: { ...DEFAULT_HERO_STATS },
    },
  };
};

export const changeAttackerTribe = (
  prevState: CombatSimulatorFormState,
  tribe: PlayableTribe,
): CombatSimulatorFormState => ({
  ...prevState,
  attacker: {
    ...prevState.attacker,
    tribe,
    troops: setHeroAmount(
      createEmptyTroops(tribe),
      getHeroAmount(prevState.attacker.troops),
    ),
    village: {
      ...prevState.attacker.village,
      breweryLevel:
        tribe === 'teutons' ? prevState.attacker.village.breweryLevel : 0,
    },
  },
});

export const changeDefenderTribe = (
  prevState: CombatSimulatorFormState,
  tribe: Tribe,
): CombatSimulatorFormState => {
  if (tribe === 'nature' && prevState.playerRole === 'defender') {
    return prevState;
  }

  return {
    ...prevState,
    defender: {
      ...prevState.defender,
      tribe,
      troops: setHeroAmount(
        createEmptyTroops(tribe),
        getHeroAmount(prevState.defender.troops),
      ),
      village: {
        wallLevel:
          tribe === 'nature' ? 0 : prevState.defender.village.wallLevel,
        residenceLevel:
          tribe === 'nature' ? 0 : prevState.defender.village.residenceLevel,
        stonemasonLevel:
          tribe === 'nature' ? 0 : prevState.defender.village.stonemasonLevel,
        trapCount: tribe === 'gauls' ? prevState.defender.village.trapCount : 0,
      },
    },
  };
};
