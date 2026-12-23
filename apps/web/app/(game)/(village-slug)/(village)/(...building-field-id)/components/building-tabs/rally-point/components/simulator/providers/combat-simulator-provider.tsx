import {
  type PropsWithChildren,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useSearchParams } from 'react-router';
import {
  getUnitsByTribe,
  getUnitsByTribeWithHero,
} from '@pillage-first/game-assets/utils/units';
import type {
  CombatCatapultTarget,
  CombatMode,
  CombatTroop,
} from '@pillage-first/types/models/combat';
import type { PlayableTribe, Tribe } from '@pillage-first/types/models/tribe';
import type { UnitId } from '@pillage-first/types/models/unit';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { parseCombatSimulatorPrefill } from 'app/(game)/(village-slug)/utils/combat-simulator-params';
import type {
  CombatSimulatorFormDefender,
  CombatSimulatorFormParticipant,
  CombatSimulatorFormReinforcement,
  CombatSimulatorFormState,
  CombatSimulatorHeroFormValues,
  CombatSimulatorHeroItemSlot,
} from '../utils/combat-simulator-form';
import {
  CombatSimulatorContext,
  type CombatSimulatorContextValue,
} from './combat-simulator-context';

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

const createEmptyTroops = (tribe: Tribe, includeHero = true): CombatTroop[] => {
  const units = includeHero
    ? getUnitsByTribeWithHero(tribe)
    : getUnitsByTribe(tribe);

  return units.map(({ id }) => ({
    unitId: id,
    amount: 0,
    smithyImprovementLevel: 0,
  }));
};

const clampInteger = (value: number, min: number, max: number) => {
  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.max(min, Math.min(max, Math.trunc(value)));
};

const normalizeTroops = (troops: CombatTroop[]): CombatTroop[] => {
  return troops.map((troop) => ({
    ...troop,
    amount: clampInteger(troop.amount, 0, Number.MAX_SAFE_INTEGER),
    smithyImprovementLevel: clampInteger(troop.smithyImprovementLevel, 0, 20),
  }));
};

const normalizeHeroStats = (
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

const setTroopSmithyImprovementLevel = (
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

const getHeroAmount = (troops: CombatTroop[]) => {
  return troops.find((troop) => troop.unitId === 'HERO')?.amount ?? 0;
};

const setHeroAmount = (
  troops: CombatTroop[],
  amount: number,
): CombatTroop[] => {
  return troops.map((troop) =>
    troop.unitId === 'HERO' ? { ...troop, amount } : troop,
  );
};

const removeHeroTroop = (troops: CombatTroop[]) => {
  return troops.filter((troop) => troop.unitId !== 'HERO');
};

const createParticipant = <TVillage,>(
  tribe: Tribe,
  village: TVillage,
): CombatSimulatorFormParticipant<TVillage> => {
  return {
    ownerId: null,
    homeVillageId: null,
    tribe,
    troops: createEmptyTroops(tribe),
    heroStats: { ...DEFAULT_HERO_STATS },
    village,
  };
};

const createReinforcement = (
  id: string,
  tribe: Tribe,
): CombatSimulatorFormReinforcement => {
  return {
    id,
    ownerId: null,
    homeVillageId: null,
    tribe,
    troops: createEmptyTroops(tribe, false),
    heroStats: { ...DEFAULT_HERO_STATS },
    village: undefined,
  };
};

const createAttacker = (tribe: Tribe) => {
  return createParticipant(tribe, { breweryLevel: 0 });
};

const createDefender = (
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

const createInitialCombatSimulatorState = (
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

export const CombatSimulatorProvider = ({ children }: PropsWithChildren) => {
  const initialTribe = useTribe();
  const [searchParams] = useSearchParams();
  const nextReinforcementId = useRef(1);
  const [state, setState] = useState<CombatSimulatorFormState>(() =>
    createInitialCombatSimulatorState(initialTribe, searchParams),
  );

  const setCombatMode = useCallback((combatMode: CombatMode) => {
    setState((prevState) => ({
      ...prevState,
      combatMode,
    }));
  }, []);

  const swapPlayerRole = useCallback(() => {
    setState((prevState) => {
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
    });
  }, []);

  const setAttackerTribe = useCallback((tribe: PlayableTribe) => {
    setState((prevState) => ({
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
    }));
  }, []);

  const setDefenderTribe = useCallback((tribe: Tribe) => {
    setState((prevState) => {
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
              tribe === 'nature'
                ? 0
                : prevState.defender.village.residenceLevel,
            stonemasonLevel:
              tribe === 'nature'
                ? 0
                : prevState.defender.village.stonemasonLevel,
            trapCount:
              tribe === 'gauls' ? prevState.defender.village.trapCount : 0,
          },
        },
      };
    });
  }, []);

  const setAttackerTroops = useCallback((troops: CombatTroop[]) => {
    setState((prevState) => ({
      ...prevState,
      attacker: { ...prevState.attacker, troops: normalizeTroops(troops) },
    }));
  }, []);

  const setDefenderTroops = useCallback((troops: CombatTroop[]) => {
    setState((prevState) => ({
      ...prevState,
      defender: { ...prevState.defender, troops: normalizeTroops(troops) },
    }));
  }, []);

  const setAttackerSmithyImprovementLevel = useCallback(
    (unitId: UnitId, smithyImprovementLevel: number) => {
      setState((prevState) => ({
        ...prevState,
        attacker: {
          ...prevState.attacker,
          troops: setTroopSmithyImprovementLevel(
            prevState.attacker.troops,
            unitId,
            smithyImprovementLevel,
          ),
        },
      }));
    },
    [],
  );

  const setDefenderSmithyImprovementLevel = useCallback(
    (unitId: UnitId, smithyImprovementLevel: number) => {
      setState((prevState) => ({
        ...prevState,
        defender: {
          ...prevState.defender,
          troops: setTroopSmithyImprovementLevel(
            prevState.defender.troops,
            unitId,
            smithyImprovementLevel,
          ),
        },
      }));
    },
    [],
  );

  const setAttackerHeroStats = useCallback(
    (heroStats: CombatSimulatorHeroFormValues) => {
      setState((prevState) => ({
        ...prevState,
        attacker: {
          ...prevState.attacker,
          heroStats: normalizeHeroStats(heroStats),
        },
      }));
    },
    [],
  );

  const setDefenderHeroStats = useCallback(
    (heroStats: CombatSimulatorHeroFormValues) => {
      setState((prevState) => ({
        ...prevState,
        defender: {
          ...prevState.defender,
          heroStats: normalizeHeroStats(heroStats),
        },
      }));
    },
    [],
  );

  const setAttackerBreweryLevel = useCallback((breweryLevel: number) => {
    setState((prevState) => ({
      ...prevState,
      attacker: {
        ...prevState.attacker,
        village: {
          ...prevState.attacker.village,
          breweryLevel: clampInteger(breweryLevel, 0, 20),
        },
      },
    }));
  }, []);

  const setCatapultTarget = useCallback<
    CombatSimulatorContextValue['setCatapultTarget']
  >((index, buildingId) => {
    setState((prevState) => {
      const [first, second] = prevState.catapultTargetIds;

      return {
        ...prevState,
        catapultTargetIds:
          index === 0 ? [buildingId, second] : [first, buildingId],
      };
    });
  }, []);

  const setCatapultTargetLevel = useCallback(
    (buildingId: CombatCatapultTarget['buildingId'], level: number) => {
      setState((prevState) => ({
        ...prevState,
        catapultTargetLevels: {
          ...prevState.catapultTargetLevels,
          [buildingId]: level,
        },
      }));
    },
    [],
  );

  const setDefenderWallLevel = useCallback((wallLevel: number) => {
    setState((prevState) => ({
      ...prevState,
      defender: {
        ...prevState.defender,
        village: {
          ...prevState.defender.village,
          wallLevel: clampInteger(wallLevel, 0, 20),
        },
      },
    }));
  }, []);

  const setDefenderResidenceLevel = useCallback((residenceLevel: number) => {
    setState((prevState) => ({
      ...prevState,
      defender: {
        ...prevState.defender,
        village: {
          ...prevState.defender.village,
          residenceLevel: clampInteger(residenceLevel, 0, 20),
        },
      },
    }));
  }, []);

  const setDefenderStonemasonLevel = useCallback((stonemasonLevel: number) => {
    setState((prevState) => ({
      ...prevState,
      defender: {
        ...prevState.defender,
        village: {
          ...prevState.defender.village,
          stonemasonLevel: clampInteger(stonemasonLevel, 0, 20),
        },
      },
    }));
  }, []);

  const setDefenderTrapCount = useCallback((trapCount: number) => {
    setState((prevState) => ({
      ...prevState,
      defender: {
        ...prevState.defender,
        village: {
          ...prevState.defender.village,
          trapCount: clampInteger(trapCount, 0, 10_000),
        },
      },
    }));
  }, []);

  const clearAttackerData = useCallback(() => {
    setState((prevState) => ({
      ...prevState,
      attacker: createAttacker(prevState.attacker.tribe),
    }));
  }, []);

  const clearDefenderData = useCallback(() => {
    setState((prevState) => ({
      ...prevState,
      defender: createDefender(
        prevState.defender.tribe,
        prevState.defender.reinforcements,
      ),
    }));
  }, []);

  const addDefenderReinforcement = useCallback(
    (tribe: Tribe = initialTribe) => {
      setState((prevState) => {
        if (tribe === 'nature') {
          return prevState;
        }

        const id = `reinforcement-${nextReinforcementId.current}`;
        nextReinforcementId.current += 1;

        return {
          ...prevState,
          defender: {
            ...prevState.defender,
            reinforcements: [
              ...prevState.defender.reinforcements,
              createReinforcement(id, tribe),
            ],
          },
        };
      });
    },
    [initialTribe],
  );

  const removeDefenderReinforcement = useCallback(
    (reinforcementId: CombatSimulatorFormReinforcement['id']) => {
      setState((prevState) => ({
        ...prevState,
        defender: {
          ...prevState.defender,
          reinforcements: prevState.defender.reinforcements.filter(
            ({ id }) => id !== reinforcementId,
          ),
        },
      }));
    },
    [],
  );

  const updateReinforcement = useCallback(
    (
      reinforcementId: CombatSimulatorFormReinforcement['id'],
      update: (
        reinforcement: CombatSimulatorFormReinforcement,
      ) => CombatSimulatorFormReinforcement,
    ) => {
      setState((prevState) => ({
        ...prevState,
        defender: {
          ...prevState.defender,
          reinforcements: prevState.defender.reinforcements.map(
            (reinforcement) =>
              reinforcement.id === reinforcementId
                ? update(reinforcement)
                : reinforcement,
          ),
        },
      }));
    },
    [],
  );

  const setDefenderReinforcementTribe = useCallback(
    (reinforcementId: CombatSimulatorFormReinforcement['id'], tribe: Tribe) => {
      if (tribe === 'nature') {
        return;
      }

      updateReinforcement(reinforcementId, (reinforcement) => ({
        ...reinforcement,
        tribe,
        troops: createEmptyTroops(tribe, false),
      }));
    },
    [updateReinforcement],
  );

  const setDefenderReinforcementTroops = useCallback(
    (
      reinforcementId: CombatSimulatorFormReinforcement['id'],
      troops: CombatTroop[],
    ) => {
      updateReinforcement(reinforcementId, (reinforcement) => ({
        ...reinforcement,
        troops: removeHeroTroop(normalizeTroops(troops)),
      }));
    },
    [updateReinforcement],
  );

  const setDefenderReinforcementSmithyImprovementLevel = useCallback(
    (
      reinforcementId: CombatSimulatorFormReinforcement['id'],
      unitId: UnitId,
      smithyImprovementLevel: number,
    ) => {
      updateReinforcement(reinforcementId, (reinforcement) => ({
        ...reinforcement,
        troops: setTroopSmithyImprovementLevel(
          reinforcement.troops,
          unitId,
          smithyImprovementLevel,
        ),
      }));
    },
    [updateReinforcement],
  );

  const clearDefenderReinforcementData = useCallback(
    (reinforcementId: CombatSimulatorFormReinforcement['id']) => {
      updateReinforcement(reinforcementId, (reinforcement) =>
        createReinforcement(reinforcement.id, reinforcement.tribe),
      );
    },
    [updateReinforcement],
  );

  const value = useMemo<CombatSimulatorContextValue>(
    () => ({
      state,
      setCombatMode,
      swapPlayerRole,
      setAttackerTribe,
      setDefenderTribe,
      setAttackerTroops,
      setDefenderTroops,
      setAttackerSmithyImprovementLevel,
      setDefenderSmithyImprovementLevel,
      setAttackerHeroStats,
      setDefenderHeroStats,
      setAttackerBreweryLevel,
      setCatapultTarget,
      setCatapultTargetLevel,
      setDefenderWallLevel,
      setDefenderResidenceLevel,
      setDefenderStonemasonLevel,
      setDefenderTrapCount,
      clearAttackerData,
      clearDefenderData,
      addDefenderReinforcement,
      removeDefenderReinforcement,
      setDefenderReinforcementTribe,
      setDefenderReinforcementTroops,
      setDefenderReinforcementSmithyImprovementLevel,
      clearDefenderReinforcementData,
    }),
    [
      state,
      setCombatMode,
      swapPlayerRole,
      setAttackerTribe,
      setDefenderTribe,
      setAttackerTroops,
      setDefenderTroops,
      setAttackerSmithyImprovementLevel,
      setDefenderSmithyImprovementLevel,
      setAttackerHeroStats,
      setDefenderHeroStats,
      setAttackerBreweryLevel,
      setCatapultTarget,
      setCatapultTargetLevel,
      setDefenderWallLevel,
      setDefenderResidenceLevel,
      setDefenderStonemasonLevel,
      setDefenderTrapCount,
      clearAttackerData,
      clearDefenderData,
      addDefenderReinforcement,
      removeDefenderReinforcement,
      setDefenderReinforcementTribe,
      setDefenderReinforcementTroops,
      setDefenderReinforcementSmithyImprovementLevel,
      clearDefenderReinforcementData,
    ],
  );

  return (
    <CombatSimulatorContext value={value}>{children}</CombatSimulatorContext>
  );
};
