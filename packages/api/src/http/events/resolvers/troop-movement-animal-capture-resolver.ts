import { getCapturedAnimals } from '@pillage-first/utils/game/animal-capture';
import {
  captureOasisAnimals,
  getCapturableAnimals,
  getEquippedCages,
} from '../../../utils/animal-capture';
import { scheduleOasisRepopulationIfEligible } from '../../../utils/oasis';
import { insertAnimalCaptureReport } from '../../../utils/report';
import {
  createReturnMovement,
  getMovementDuration,
  getTravelDuration,
  validateTroopDeparture,
} from '../../../utils/troop-movements';
import { removeTroops } from '../../../utils/troops';
import { defineEventResolver } from '../resolver';

export const animalCaptureMovementResolver =
  defineEventResolver<'troopMovementAnimalCapture'>(
    (database, event) => ({
      validate: () => {
        const { troops, targetTileId } = event;

        if (troops.HERO !== 1 || Object.keys(troops).length !== 1) {
          return ['Only the hero can capture animals'];
        }

        if (!getCapturableAnimals(database, targetTileId).length) {
          return ['Target must be an unoccupied oasis with animals'];
        }

        if (!getEquippedCages(database, event.villageId)?.amount) {
          return ['The hero must have cages equipped'];
        }

        return validateTroopDeparture(database, event);
      },
      duration: () => {
        return getMovementDuration(database, () =>
          getTravelDuration(database, event),
        );
      },
      afterInsert: () => {
        removeTroops(
          database,
          event.originTileId,
          event.originTileId,
          event.troops,
        );
      },
    }),
    (database, event, createEvents) => {
      const { villageId, targetTileId, originTileId, resolvesAt } = event;

      const capture = captureOasisAnimals(database, event);

      if (capture) {
        insertAnimalCaptureReport(database, {
          villageId,
          timestamp: resolvesAt,
          villageTileId: originTileId,
          animals: getCapturedAnimals(capture.animals),
        });
      }

      if (capture?.cleared) {
        scheduleOasisRepopulationIfEligible(
          createEvents,
          database,
          targetTileId,
          resolvesAt,
          'clear',
        );
      }

      createReturnMovement(database, createEvents, event, {
        ...event.troops,
        ...capture?.animals,
      });

      return {
        affectedVillageIds: [villageId],
        affectedTileIds: [originTileId, targetTileId],
      };
    },
  );
