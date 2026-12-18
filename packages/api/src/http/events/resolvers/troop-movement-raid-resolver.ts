import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { calculateTotalCarryCapacity } from '@pillage-first/game-assets/utils/troops';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { villageSchema } from '@pillage-first/types/models/village';
import { selectPlayerVillageIdByTileIdQuery } from '../../../queries/village-queries';
import {
  getCombatTarget,
  stealResourcesFromTarget,
} from '../../../utils/combat';
import {
  getMovementDuration,
  getTravelDuration,
} from '../../../utils/troop-movements';
import { removeTroops, validateTroopMovement } from '../../../utils/troops';
import { defineEventResolver, type Resolver } from '../resolver';

const resolveRaidMovement: Resolver<GameEvent<'troopMovementRaid'>> = (
  database,
  args,
  createEvents,
) => {
  const { villageId, resolvesAt, troops, originTileId, targetTileId } = args;

  const { targetVillageId, crannyCapacity } = getCombatTarget(database, args);

  const loot = stealResourcesFromTarget(
    database,
    targetVillageId,
    targetTileId,
    resolvesAt,
    calculateTotalCarryCapacity(troops),
    crannyCapacity,
  );

  createEvents<'troopMovementReturn'>(database, {
    villageId,
    troops,
    startsAt: resolvesAt,
    targetTileId: originTileId,
    originTileId: targetTileId,
    type: 'troopMovementReturn',
    originalMovementType: 'troopMovementRaid',
    loot,
  });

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

export const raidMovementResolver = defineEventResolver<'troopMovementRaid'>(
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
  resolveRaidMovement,
);
