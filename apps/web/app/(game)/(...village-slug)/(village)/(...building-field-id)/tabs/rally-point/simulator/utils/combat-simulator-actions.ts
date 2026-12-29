import type {
  CombatCatapultTarget,
  CombatMode,
  CombatTroop,
} from '@pillage-first/types/models/combat';
import type { PlayableTribe, Tribe } from '@pillage-first/types/models/tribe';
import type { UnitId } from '@pillage-first/types/models/unit';
import type {
  CombatSimulatorFormReinforcement,
  CombatSimulatorFormState,
  CombatSimulatorHeroFormValues,
} from './combat-simulator-form';
import {
  changeAttackerTribe,
  changeDefenderTribe,
  clampInteger,
  createAttacker,
  createDefender,
  createEmptyTroops,
  createReinforcement,
  normalizeHeroStats,
  normalizeTroops,
  removeHeroTroop,
  setTroopSmithyImprovementLevel,
  swapPlayerRole,
} from './combat-simulator-state';

export type CombatSimulatorActions = {
  setCombatMode: (combatMode: CombatMode) => void;
  swapPlayerRole: () => void;
  setAttackerTribe: (tribe: PlayableTribe) => void;
  setDefenderTribe: (tribe: Tribe) => void;
  setAttackerTroops: (troops: CombatTroop[]) => void;
  setDefenderTroops: (troops: CombatTroop[]) => void;
  setAttackerSmithyImprovementLevel: (
    unitId: UnitId,
    smithyImprovementLevel: number,
  ) => void;
  setDefenderSmithyImprovementLevel: (
    unitId: UnitId,
    smithyImprovementLevel: number,
  ) => void;
  setAttackerHeroStats: (heroStats: CombatSimulatorHeroFormValues) => void;
  setDefenderHeroStats: (heroStats: CombatSimulatorHeroFormValues) => void;
  setAttackerBreweryLevel: (breweryLevel: number) => void;
  setCatapultTarget: (
    ...target:
      | [index: 0, buildingId: CombatCatapultTarget['buildingId']]
      | [index: 1, buildingId: CombatCatapultTarget['buildingId'] | null]
  ) => void;
  setCatapultTargetLevel: (
    buildingId: CombatCatapultTarget['buildingId'],
    level: number,
  ) => void;
  setDefenderWallLevel: (wallLevel: number) => void;
  setDefenderResidenceLevel: (residenceLevel: number) => void;
  setDefenderStonemasonLevel: (stonemasonLevel: number) => void;
  setDefenderTrapCount: (trapCount: number) => void;
  clearAttackerData: () => void;
  clearDefenderData: () => void;
  addDefenderReinforcement: (tribe?: Tribe) => void;
  removeDefenderReinforcement: (
    reinforcementId: CombatSimulatorFormReinforcement['id'],
  ) => void;
  setDefenderReinforcementTribe: (
    reinforcementId: CombatSimulatorFormReinforcement['id'],
    tribe: Tribe,
  ) => void;
  setDefenderReinforcementTroops: (
    reinforcementId: CombatSimulatorFormReinforcement['id'],
    troops: CombatTroop[],
  ) => void;
  setDefenderReinforcementSmithyImprovementLevel: (
    reinforcementId: CombatSimulatorFormReinforcement['id'],
    unitId: UnitId,
    smithyImprovementLevel: number,
  ) => void;
  clearDefenderReinforcementData: (
    reinforcementId: CombatSimulatorFormReinforcement['id'],
  ) => void;
};

type UpdateState = (
  update: (state: CombatSimulatorFormState) => CombatSimulatorFormState,
) => void;

export const createCombatSimulatorActions = (
  setState: UpdateState,
  initialTribe: Tribe,
  getNextReinforcementId: () => string,
): CombatSimulatorActions => {
  const updateReinforcement = (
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
  };

  const setDefenderVillageValue = (
    key: keyof CombatSimulatorFormState['defender']['village'],
    value: number,
  ) => {
    setState((state) => ({
      ...state,
      defender: {
        ...state.defender,
        village: {
          ...state.defender.village,
          [key]: clampInteger(value, 0, key === 'trapCount' ? 10_000 : 20),
        },
      },
    }));
  };

  return {
    setCombatMode: (combatMode) => {
      setState((prevState) => ({
        ...prevState,
        combatMode,
      }));
    },

    swapPlayerRole: () => setState(swapPlayerRole),
    setAttackerTribe: (tribe) =>
      setState((state) => changeAttackerTribe(state, tribe)),
    setDefenderTribe: (tribe) =>
      setState((state) => changeDefenderTribe(state, tribe)),
    setAttackerTroops: (troops) => {
      setState((prevState) => ({
        ...prevState,
        attacker: { ...prevState.attacker, troops: normalizeTroops(troops) },
      }));
    },

    setDefenderTroops: (troops) => {
      setState((prevState) => ({
        ...prevState,
        defender: { ...prevState.defender, troops: normalizeTroops(troops) },
      }));
    },

    setAttackerSmithyImprovementLevel: (unitId, smithyImprovementLevel) => {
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

    setDefenderSmithyImprovementLevel: (unitId, smithyImprovementLevel) => {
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

    setAttackerHeroStats: (heroStats) => {
      setState((prevState) => ({
        ...prevState,
        attacker: {
          ...prevState.attacker,
          heroStats: normalizeHeroStats(heroStats),
        },
      }));
    },

    setDefenderHeroStats: (heroStats) => {
      setState((prevState) => ({
        ...prevState,
        defender: {
          ...prevState.defender,
          heroStats: normalizeHeroStats(heroStats),
        },
      }));
    },

    setAttackerBreweryLevel: (breweryLevel) => {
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
    },

    setCatapultTarget: (index, buildingId) => {
      setState((prevState) => {
        const [first, second] = prevState.catapultTargetIds;

        return {
          ...prevState,
          catapultTargetIds:
            index === 0 ? [buildingId, second] : [first, buildingId],
        };
      });
    },

    setCatapultTargetLevel: (buildingId, level) => {
      setState((prevState) => ({
        ...prevState,
        catapultTargetLevels: {
          ...prevState.catapultTargetLevels,
          [buildingId]: level,
        },
      }));
    },

    setDefenderWallLevel: (value) =>
      setDefenderVillageValue('wallLevel', value),
    setDefenderResidenceLevel: (value) =>
      setDefenderVillageValue('residenceLevel', value),
    setDefenderStonemasonLevel: (value) =>
      setDefenderVillageValue('stonemasonLevel', value),
    setDefenderTrapCount: (value) =>
      setDefenderVillageValue('trapCount', value),
    clearAttackerData: () => {
      setState((prevState) => ({
        ...prevState,
        attacker: createAttacker(prevState.attacker.tribe),
      }));
    },

    clearDefenderData: () => {
      setState((prevState) => ({
        ...prevState,
        defender: createDefender(
          prevState.defender.tribe,
          prevState.defender.reinforcements,
        ),
      }));
    },

    addDefenderReinforcement: (tribe = initialTribe) => {
      if (tribe === 'nature') {
        return;
      }

      const id = getNextReinforcementId();

      setState((prevState) => ({
        ...prevState,
        defender: {
          ...prevState.defender,
          reinforcements: [
            ...prevState.defender.reinforcements,
            createReinforcement(id, tribe),
          ],
        },
      }));
    },

    removeDefenderReinforcement: (reinforcementId) => {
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

    setDefenderReinforcementTribe: (reinforcementId, tribe) => {
      if (tribe === 'nature') {
        return;
      }

      updateReinforcement(reinforcementId, (reinforcement) => ({
        ...reinforcement,
        tribe,
        troops: createEmptyTroops(tribe, false),
      }));
    },

    setDefenderReinforcementTroops: (reinforcementId, troops) => {
      updateReinforcement(reinforcementId, (reinforcement) => ({
        ...reinforcement,
        troops: removeHeroTroop(normalizeTroops(troops)),
      }));
    },

    setDefenderReinforcementSmithyImprovementLevel: (
      reinforcementId,
      unitId,
      smithyImprovementLevel,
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

    clearDefenderReinforcementData: (reinforcementId) => {
      updateReinforcement(reinforcementId, (reinforcement) =>
        createReinforcement(reinforcement.id, reinforcement.tribe),
      );
    },
  };
};
