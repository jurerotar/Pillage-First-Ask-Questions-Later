import type { GameEvent } from '@pillage-first/types/models/game-event';
import { selectReinforcementTargetQuery } from '../../../queries/village-queries';
import { moveTroopWheatConsumption } from '../../../utils/reinforcements';
import { insertMovementReport } from '../../../utils/report';
import {
  getMovementDuration,
  getTravelDuration,
  returnTroopsOnArrival,
  validateFriendlyMovement,
} from '../../../utils/troop-movements';
import { addTroops, removeTroops } from '../../../utils/troops';
import { reinforcementTargetRowSchema } from '../../../utils/zod/troop-movement-schemas';
import { defineEventResolver, type Resolver } from '../resolver';

const resolveReinforcementMovement: Resolver<
  GameEvent<'troopMovementReinforcements'>
> = (database, args, createEvents) => {
  if (args.onArrival === 'return') {
    return returnTroopsOnArrival(database, createEvents, args);
  }

  const { originTileId, targetTileId, troops, resolvesAt, villageId } = args;

  const { tileType: targetTileType, villageId: targetVillageId } =
    database.selectObject({
      sql: selectReinforcementTargetQuery,
      bind: { $tile_id: targetTileId },
      schema: reinforcementTargetRowSchema,
    })!;

  insertMovementReport(database, {
    ...args,
    movementType: 'reinforcement',
  });

  addTroops(database, targetTileId, originTileId, troops);

  if (targetTileType !== 'oasis') {
    moveTroopWheatConsumption(
      database,
      troops,
      originTileId,
      targetTileId,
      resolvesAt,
    );
  }

  return {
    affectedVillageIds: [
      villageId,
      targetTileType === 'oasis' ? null : targetVillageId,
    ],
    affectedTileIds: [originTileId, targetTileId],
  };
};

export const reinforcementMovementResolver =
  defineEventResolver<'troopMovementReinforcements'>(
    (database, event) => ({
      validate: () => validateFriendlyMovement(database, event),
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
    resolveReinforcementMovement,
  );
