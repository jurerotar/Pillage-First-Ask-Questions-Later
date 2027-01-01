import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { villageSchema } from '@pillage-first/types/models/village';
import { selectPlayerVillageIdByTileIdQuery } from '../../../queries/village-queries';
import { calculateAdventureDuration } from '../../../utils/adventures';
import { insertMovementReport } from '../../../utils/report';
import { addResourceSiteResourcesAt } from '../../../utils/resource-site';
import {
  getMovementDuration,
  getTravelDuration,
} from '../../../utils/troop-movements';
import { addTroops } from '../../../utils/troops';
import { defineEventResolver, type Resolver } from '../resolver';

const resolveReturnMovement: Resolver<GameEvent<'troopMovementReturn'>> = (
  database,
  args,
) => {
  const { villageId, originTileId, targetTileId, troops, loot, resolvesAt } =
    args;

  if (args.originalMovementType === 'troopMovementAnimalCapture') {
    const { HERO, ...animals } = troops;

    addTroops(database, targetTileId, targetTileId, { HERO });

    if (Object.keys(animals).length > 0) {
      addTroops(database, targetTileId, originTileId, animals);

      insertMovementReport(database, {
        ...args,
        movementType: 'reinforcement',
        troops: animals,
      });
    }
  } else {
    addTroops(database, targetTileId, targetTileId, troops);
  }

  if (loot?.some((amount) => amount > 0)) {
    addResourceSiteResourcesAt(database, targetTileId, resolvesAt, loot);
  }

  const targetVillageIds = database.selectValues({
    sql: selectPlayerVillageIdByTileIdQuery,
    bind: { $tile_id: targetTileId, $player_id: PLAYER_ID },
    schema: villageSchema.shape.id,
  });

  return {
    affectedVillageIds: [villageId, ...targetVillageIds],
    affectedTileIds: [originTileId, targetTileId],
  };
};

export const returnMovementResolver =
  defineEventResolver<'troopMovementReturn'>(
    (database, event) => ({
      validate: () => [],
      duration: () => {
        return getMovementDuration(database, () => {
          if (event.originalMovementType === 'troopMovementAdventure') {
            return calculateAdventureDuration(database, true);
          }

          // Calculate from the troops' village so its speed bonuses apply.
          return getTravelDuration(database, {
            ...event,
            originTileId: event.targetTileId,
            targetTileId: event.originTileId,
          });
        });
      },
    }),
    resolveReturnMovement,
  );
