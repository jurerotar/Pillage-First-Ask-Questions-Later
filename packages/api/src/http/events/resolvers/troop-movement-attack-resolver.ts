import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { calculateTotalCarryCapacity } from '@pillage-first/game-assets/utils/troops';
import { villageSchema } from '@pillage-first/types/models/village';
import { calculateComputedEffect } from '@pillage-first/utils/game/calculate-computed-effect';
import { selectMovementTargetExistsQuery } from '../../../queries/troop-movement-queries';
import { selectPlayerVillageIdByTileIdQuery } from '../../../queries/village-queries';
import { stealResourcesFromTarget } from '../../../utils/combat-state';
import { getVillageEffects } from '../../../utils/effects';
import { scheduleOasisRepopulationIfEligible } from '../../../utils/oasis';
import {
  createReturnMovement,
  getMovementDuration,
  getTravelDuration,
  isVillageOrOasis,
  returnTroopsOnArrival,
  validateTroopDeparture,
} from '../../../utils/troop-movements';
import { removeTroops } from '../../../utils/troops';
import { coercedBooleanSchema } from '../../../utils/zod/primitive-schemas';
import { defineEventResolver } from '../resolver';

export const attackMovementResolver =
  defineEventResolver<'troopMovementAttack'>(
    (database, event) => ({
      validate: () => {
        const { targetTileId } = event;

        const tileExists = database.selectValue({
          sql: selectMovementTargetExistsQuery,
          bind: { $target_tile_id: targetTileId },
          schema: coercedBooleanSchema,
        });

        const errors = tileExists ? [] : ['Target tile does not exist'];

        if (!isVillageOrOasis(database, targetTileId)) {
          errors.push('Target must be a village or an oasis');
        }

        if (errors.length === 0) {
          errors.push(...validateTroopDeparture(database, event));
        }

        return errors;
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
      if (event.onArrival === 'return') {
        return returnTroopsOnArrival(database, createEvents, event);
      }

      let crannyCapacity = 0;

      const effects = getVillageEffects(
        database,
        event.targetTileId,
        'crannyCapacity',
      );

      if (effects.some(({ type }) => type === 'base')) {
        const { total } = calculateComputedEffect(
          'crannyCapacity',
          effects,
          event.targetTileId,
        );

        crannyCapacity = total;
      }

      const loot = stealResourcesFromTarget(
        database,
        event.targetTileId,
        event.resolvesAt,
        calculateTotalCarryCapacity(event.troops),
        crannyCapacity,
      );

      scheduleOasisRepopulationIfEligible(
        createEvents,
        database,
        event.targetTileId,
        event.resolvesAt,
        'clear',
      );

      createReturnMovement(database, createEvents, event, event.troops, loot);

      const targetVillageIds = database.selectValues({
        sql: selectPlayerVillageIdByTileIdQuery,
        bind: { $tile_id: event.targetTileId, $player_id: PLAYER_ID },
        schema: villageSchema.shape.id,
      });

      return {
        affectedVillageIds: [event.villageId, ...targetVillageIds],
        affectedTileIds: [event.originTileId, event.targetTileId],
      };
    },
  );
