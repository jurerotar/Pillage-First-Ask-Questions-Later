import type { GameEvent } from '@pillage-first/types/models/game-event';
import { villageSchema } from '@pillage-first/types/models/village';
import { selectRelocationTargetVillageIdByTileIdQuery } from '../../../queries/troop-movement-queries';
import { relocateHero } from '../../../utils/hero';
import { moveTroopWheatConsumption } from '../../../utils/reinforcements';
import { insertMovementReport } from '../../../utils/report';
import {
  getMovementDuration,
  getTravelDuration,
} from '../../../utils/troop-movements';
import {
  addTroops,
  removeTroops,
  validateTroopMovement,
} from '../../../utils/troops';
import { defineEventResolver, type Resolver } from '../resolver';

const resolveRelocationMovement: Resolver<
  GameEvent<'troopMovementRelocation'>
> = (database, args) => {
  const { originTileId, targetTileId, troops, resolvesAt, villageId } = args;

  const targetVillageId = database.selectValue({
    sql: selectRelocationTargetVillageIdByTileIdQuery,
    bind: { $tile_id: targetTileId },
    schema: villageSchema.shape.id,
  })!;

  insertMovementReport(database, {
    ...args,
    movementType: 'relocation',
  });

  addTroops(
    database,
    troops.map((troop) => ({
      ...troop,
      tileId: targetTileId,
      sourceTileId: targetTileId,
    })),
  );

  if (troops.some(({ unitId }) => unitId === 'HERO')) {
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
    resolveRelocationMovement,
  );
