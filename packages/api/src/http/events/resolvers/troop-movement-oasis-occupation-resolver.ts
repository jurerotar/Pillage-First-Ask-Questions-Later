import { scheduleOasisRepopulationIfEligible } from '../../../utils/oasis';
import {
  fightForOasis,
  hasFreeOasisSlot,
  validateOccupationTarget,
} from '../../../utils/oasis-occupation';
import {
  createReturnMovement,
  getMovementDuration,
  getTravelDuration,
  validateTroopDeparture,
} from '../../../utils/troop-movements';
import { removeTroops } from '../../../utils/troops';
import { defineEventResolver } from '../resolver';

export const oasisOccupationMovementResolver =
  defineEventResolver<'troopMovementOasisOccupation'>(
    (database, event) => ({
      validate: () => {
        const { villageId, troops } = event;
        const { target, errors } = validateOccupationTarget(database, event);

        if (!target) {
          return errors;
        }

        if (!hasFreeOasisSlot(database, villageId)) {
          errors.push('No free oasis occupation slots available');
        }

        if (troops.HERO !== 1) {
          errors.push('Hero must be present in selected troops');
        }

        return errors.length ? errors : validateTroopDeparture(database, event);
      },
      duration: () => {
        return getMovementDuration(database, () => {
          return getTravelDuration(database, event);
        });
      },
      afterInsert: () => {
        const { originTileId, troops } = event;

        removeTroops(database, originTileId, originTileId, troops);
      },
    }),
    (database, event, createEvents) => {
      const { originTileId, targetTileId, resolvesAt, villageId } = event;
      const { target, errors } = validateOccupationTarget(database, event);

      if (!target || errors.length > 0) {
        createReturnMovement(database, createEvents, event, event.troops);

        return {
          affectedVillageIds: [villageId],
          affectedTileIds: [originTileId, targetTileId],
        };
      }

      const { survivors, reinforcementTileIds, cleared } = fightForOasis(
        database,
        event,
        target.ownerVillageId,
      );

      if (cleared) {
        scheduleOasisRepopulationIfEligible(
          createEvents,
          database,
          targetTileId,
          resolvesAt,
          'clear',
        );
      }

      createReturnMovement(database, createEvents, event, survivors);

      return {
        affectedVillageIds: [villageId, target.ownerVillageId],
        affectedTileIds: [originTileId, targetTileId, ...reinforcementTileIds],
      };
    },
  );
