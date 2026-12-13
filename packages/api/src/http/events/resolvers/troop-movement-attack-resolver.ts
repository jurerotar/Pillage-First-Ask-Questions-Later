import {
  movementCreation,
  resolveOffensiveMovement,
} from '../../../utils/troop-movements';
import { defineEventResolver } from '../resolver';

export const attackMovementResolver =
  defineEventResolver<'troopMovementAttack'>(
    movementCreation,
    resolveOffensiveMovement,
  );
