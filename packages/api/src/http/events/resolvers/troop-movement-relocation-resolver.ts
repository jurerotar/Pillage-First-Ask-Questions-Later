import type { GameEvent } from '@pillage-first/types/models/game-event';
import { villageSchema } from '@pillage-first/types/models/village';
import { selectMovementTargetVillageIdByTileIdQuery } from '../../../queries/troop-movement-queries';
import { relocateHero } from '../../../utils/hero';
import { moveTroopWheatConsumption } from '../../../utils/reinforcements';
import { insertMovementReport } from '../../../utils/report';
import {
  getMovementDuration,
  getTravelDuration,
  returnTroopsOnArrival,
  validateFriendlyMovement,
} from '../../../utils/troop-movements';
import { addTroops, removeTroops } from '../../../utils/troops';
import { defineEventResolver, type Resolver } from '../resolver';

const resolveRelocationMovement: Resolver<
  GameEvent<'troopMovementRelocation'>
> = (database, args, createEvents) => {
  if (args.onArrival === 'return') {
    return returnTroopsOnArrival(database, createEvents, args);
  }

  const { originTileId, targetTileId, troops, resolvesAt, villageId } = args;

  const targetVillageId = database.selectValue({
    sql: selectMovementTargetVillageIdByTileIdQuery,
    bind: { $tile_id: targetTileId },
    schema: villageSchema.shape.id,
  })!;

  insertMovementReport(database, {
    ...args,
    movementType: 'relocation',
  });

  addTroops(database, targetTileId, targetTileId, troops);

  if (troops.HERO !== undefined) {
    relocateHero(database, villageId, targetVillageId, resolvesAt);
  }

  moveTroopWheatConsumption(
    database,
    troops,
    originTileId,
    targetTileId,
    resolvesAt,
  );

  return {
    affectedVillageIds: [villageId, targetVillageId],
    affectedTileIds: [originTileId, targetTileId],
  };
};

export const relocationMovementResolver =
  defineEventResolver<'troopMovementRelocation'>(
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
    resolveRelocationMovement,
  );
