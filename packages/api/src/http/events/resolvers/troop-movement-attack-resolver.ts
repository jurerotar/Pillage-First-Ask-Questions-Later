import {
  getMovementDuration,
  getTravelDuration,
  resolveOffensiveMovement,
} from '../../../utils/troop-movements';
import { removeTroops, validateTroopMovement } from '../../../utils/troops';
import { defineEventResolver } from '../resolver';

export const attackMovementResolver =
  defineEventResolver<'troopMovementAttack'>(
    (database, event) => ({
      validate: (now) => {
        const errors = validateTroopMovement(database, event, now);

        if (errors.length > 0) {
          throw new Error(errors[0]);
        }
      },
      duration: () => {
        return getMovementDuration(database, () =>
          getTravelDuration(database, event),
        );
      },
      afterInsert: () => {
        removeTroops(database, event.troops);
      },
    }),
    resolveOffensiveMovement,
  );
