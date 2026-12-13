import type { GameEvent } from '@pillage-first/types/models/game-event';
import { occupyOasisForVillage } from '../../../utils/oasis';
import {
  getMovementDuration,
  getTravelDuration,
} from '../../../utils/troop-movements';
import { removeTroops, validateTroopMovement } from '../../../utils/troops';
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
    resolveOasisOccupationMovement,
  );
