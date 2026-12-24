import { ANIMAL_CAGE_ITEM_ID } from '@pillage-first/game-assets/utils/hunters-lodge';
import type { TroopAmounts } from '@pillage-first/types/models/troop';
import { scheduleOasisRepopulation } from '../../../utils/oasis';
import {
  getAnimals,
  getCages,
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

        if (!getAnimals(database, targetTileId).length) {
          return ['Target must be an unoccupied oasis with animals'];
        }

        if (!getCages(database, event.villageId)?.amount) {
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

      const cages = getCages(database, villageId);
      const captured: TroopAmounts = {};

      if (cages) {
        let remaining = cages.amount;

        for (const { unit, amount } of getAnimals(database, targetTileId)) {
          if (!remaining) {
            break;
          }

          const count = Math.min(amount, remaining);
          captured[unit] = count;
          remaining -= count;
        }

        if (remaining < cages.amount) {
          removeTroops(database, targetTileId, targetTileId, captured);

          const where =
            "WHERE hero_id = $hero AND slot = 'consumable' AND item_id = $item";
          const bind = { $hero: cages.id, $item: ANIMAL_CAGE_ITEM_ID };

          if (remaining) {
            database.exec({
              sql: `UPDATE hero_equipped_items SET amount = $amount ${where}`,
              bind: { ...bind, $amount: remaining },
            });
          } else {
            database.exec({
              sql: `DELETE FROM hero_equipped_items ${where}`,
              bind,
            });
          }

          scheduleOasisRepopulation(
            createEvents,
            database,
            targetTileId,
            resolvesAt,
            'clear',
          );
        }
      }

      createEvents<'troopMovementReturn'>(database, {
        type: 'troopMovementReturn',
        originalMovementType: event.type,
        startsAt: resolvesAt,
        villageId,
        originTileId: targetTileId,
        targetTileId: originTileId,
        troops: { ...event.troops, ...captured },
      });

      return {
        affectedVillageIds: [villageId],
        affectedTileIds: [originTileId, targetTileId],
      };
    },
  );
