import {
  movementCreation,
  resolveOffensiveMovement,
} from '../../../utils/troop-movements';
import { defineEventResolver } from '../resolver';

export const raidMovementResolver = defineEventResolver<'troopMovementRaid'>(
  movementCreation,
  resolveOffensiveMovement,
);
