import { describe, expect, test } from 'vitest';
import { createCombatSimulatorActions } from '../combat-simulator-actions';
import { getHeroAmount, setHeroAmount } from '../combat-simulator-form';
import { createInitialCombatSimulatorState } from '../combat-simulator-state';

const createSimulator = (params = '') => {
  let state = createInitialCombatSimulatorState(
    'gauls',
    new URLSearchParams(params),
  );
  let nextId = 1;
  const actions = createCombatSimulatorActions(
    (update) => {
      state = update(state);
    },
    'gauls',
    () => String(nextId++),
  );

  return { actions, getState: () => state };
};

describe('combat simulator actions', () => {
  test('moves the hero and stats with the player when swapping roles', () => {
    const { actions, getState } = createSimulator();
    const { attacker } = getState();
    actions.setAttackerTroops(setHeroAmount(attacker.troops, 1));
    actions.setAttackerHeroStats({ ...attacker.heroStats, hp: 42 });
    actions.swapPlayerRole();

    expect(getHeroAmount(getState().attacker.troops)).toBe(0);
    expect(getState().attacker.heroStats.hp).toBe(100);
    expect(getHeroAmount(getState().defender.troops)).toBe(1);
    expect(getState().defender.heroStats.hp).toBe(42);

    actions.setDefenderTribe('nature');
    expect(getState().defender.tribe).toBe('gauls');

    actions.swapPlayerRole();
    expect(getState().attacker.heroStats.hp).toBe(42);
    expect(getHeroAmount(getState().defender.troops)).toBe(0);
  });

  test('preserves prefilled animals when the player tries to defend as nature', () => {
    const { actions, getState } = createSimulator(
      'defenderTribe=nature&defenderTroops=RAT%3A7',
    );
    const before = getState();
    actions.swapPlayerRole();

    expect(getState()).toBe(before);
    expect(before.defender.troops).toContainEqual(
      expect.objectContaining({ unitId: 'RAT', amount: 7 }),
    );
  });

  test('clamps building levels and traps and clears traps on a tribe change', () => {
    const { actions, getState } = createSimulator();
    actions.setDefenderWallLevel(21);
    actions.setDefenderResidenceLevel(4.5);
    actions.setDefenderStonemasonLevel(-1);
    actions.setDefenderTrapCount(10001);

    expect(getState().defender.village).toEqual({
      wallLevel: 20,
      residenceLevel: 4,
      stonemasonLevel: 0,
      trapCount: 10000,
    });
    actions.setDefenderTribe('teutons');
    expect(getState().defender.village.trapCount).toBe(0);
  });

  test('updates only the selected reinforcement and preserves it when clearing the defender', () => {
    const { actions, getState } = createSimulator();
    actions.addDefenderReinforcement('nature');
    actions.addDefenderReinforcement();
    actions.addDefenderReinforcement('teutons');
    const [first, second] = getState().defender.reinforcements;
    expect(first.id).toBe('1');
    expect(second.id).toBe('2');

    actions.setDefenderReinforcementTroops(first.id, [
      { ...first.troops[0], amount: 5.5, smithyImprovementLevel: 24 },
      { unitId: 'HERO', amount: 1, smithyImprovementLevel: 0 },
    ]);
    actions.clearDefenderData();

    const { reinforcements } = getState().defender;
    expect(reinforcements[0].troops).toEqual([
      { ...first.troops[0], amount: 5, smithyImprovementLevel: 20 },
    ]);
    expect(reinforcements[1]).toBe(second);

    actions.removeDefenderReinforcement(first.id);
    expect(getState().defender.reinforcements).toEqual([second]);
  });
});
