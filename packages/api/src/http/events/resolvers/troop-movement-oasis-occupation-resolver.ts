import type { GameEvent } from '@pillage-first/types/models/game-event';
import {
  selectMovementTargetExistsQuery,
  selectOasisOccupationSlotsQuery,
  selectOasisOccupationTargetQuery,
} from '../../../queries/troop-movement-queries';
import { occupyOasisForVillage } from '../../../utils/oasis';
import {
  getMovementDuration,
  getTravelDuration,
  validateTroopDeparture,
} from '../../../utils/troop-movements';
import { removeTroops } from '../../../utils/troops';
import { coercedBooleanSchema } from '../../../utils/zod/primitive-schemas';
import {
  oasisOccupationSlotsRowSchema,
  oasisOccupationTargetRowSchema,
} from '../../../utils/zod/troop-movement-schemas';
import { defineEventResolver, type Resolver } from '../resolver';

const resolveOasisOccupationMovement: Resolver<
  GameEvent<'troopMovementOasisOccupation'>
> = (database, args, createEvents) => {
  const { originTileId, targetTileId, resolvesAt, troops, villageId, type } =
    args;

  const { previousOwnerVillageId } = occupyOasisForVillage(
    database,
    villageId,
    targetTileId,
    resolvesAt,
  );

  createEvents<'troopMovementReturn'>(database, {
    villageId,
    originTileId: targetTileId,
    startsAt: resolvesAt,
    targetTileId: originTileId,
    type: 'troopMovementReturn',
    originalMovementType: type,
    troops,
  });

  return {
    affectedVillageIds: [villageId, previousOwnerVillageId],
    affectedTileIds: [originTileId, targetTileId],
  };
};

export const oasisOccupationMovementResolver =
  defineEventResolver<'troopMovementOasisOccupation'>(
    (database, event) => ({
      validate: () => {
        const { targetTileId, troops, villageId } = event;

        const tileExists = database.selectValue({
          sql: selectMovementTargetExistsQuery,
          bind: { $target_tile_id: targetTileId },
          schema: coercedBooleanSchema,
        });

        const errors = tileExists ? [] : ['Target tile does not exist'];

        const oasisStatus = database.selectObject({
          sql: selectOasisOccupationTargetQuery,
          bind: { $target_tile_id: targetTileId, $village_id: villageId },
          schema: oasisOccupationTargetRowSchema,
        });

        if (oasisStatus?.is_oasis) {
          if (oasisStatus.is_occupied_by_you) {
            errors.push('Oasis is already occupied by you');
          }

          const { occupiedOases, occupiedOasisSlots } = database.selectObject({
            sql: selectOasisOccupationSlotsQuery,
            bind: {
              $village_id: villageId,
            },
            schema: oasisOccupationSlotsRowSchema,
          })!;

          if (occupiedOases >= (occupiedOasisSlots ?? 0)) {
            errors.push('No free oasis occupation slots available');
          }

          const hasHero = troops.HERO !== undefined;

          if (!hasHero) {
            errors.push('Hero must be present in selected troops');
          }
        } else {
          errors.push('Target must be an oasis');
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
    resolveOasisOccupationMovement,
  );
