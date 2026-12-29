import { type PropsWithChildren, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useTribe } from 'app/(game)/(...village-slug)/hooks/use-tribe';
import { createCombatSimulatorActions } from '../utils/combat-simulator-actions';
import { createInitialCombatSimulatorState } from '../utils/combat-simulator-state';
import {
  CombatSimulatorContext,
  type CombatSimulatorContextValue,
} from './combat-simulator-context';

export const CombatSimulatorProvider = ({ children }: PropsWithChildren) => {
  const initialTribe = useTribe();
  const [searchParams] = useSearchParams();
  const nextReinforcementId = useRef(1);
  const [state, setState] = useState(() =>
    createInitialCombatSimulatorState(initialTribe, searchParams),
  );

  const actions = useMemo(
    () =>
      createCombatSimulatorActions(setState, initialTribe, () => {
        const id = `reinforcement-${nextReinforcementId.current}`;
        nextReinforcementId.current += 1;

        return id;
      }),
    [initialTribe],
  );
  const value = useMemo<CombatSimulatorContextValue>(
    () => ({ state, ...actions }),
    [state, actions],
  );

  return (
    <CombatSimulatorContext value={value}>{children}</CombatSimulatorContext>
  );
};
