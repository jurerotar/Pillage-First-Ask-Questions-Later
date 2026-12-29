import { createContext } from 'react';
import type { CombatSimulatorActions } from '../utils/combat-simulator-actions';
import type { CombatSimulatorFormState } from '../utils/combat-simulator-form';

export type CombatSimulatorContextValue = CombatSimulatorActions & {
  state: CombatSimulatorFormState;
};

export const CombatSimulatorContext =
  createContext<CombatSimulatorContextValue | null>(null);
