import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { selectFriendlyMovementTargetQuery } from '../../../queries/troop-movement-queries';
import { selectVillageIdAndTileIdQuery } from '../../../queries/village-queries';
import { moveTroopWheatConsumption } from '../../../utils/reinforcements';
import { insertMovementReport } from '../../../utils/report';
import {
  getMovementDuration,
  getTravelDuration,
  validateTroopDeparture,
} from '../../../utils/troop-movements';
import { addTroops, removeTroops } from '../../../utils/troops';
import {
  reinforcementTargetRowSchema,
  troopTargetRowSchema,
} from '../../../utils/zod/troop-movement-schemas';
import { defineEventResolver, type Resolver } from '../resolver';

const resolveReinforcementMovement: Resolver<
  GameEvent<'troopMovementReinforcements'>
> = (database, args) => {
  const { originTileId, targetTileId, troops, resolvesAt, villageId } = args;

  const { tileType: targetTileType, villageId: targetVillageId } =
    database.selectObject({
      sql: selectVillageIdAndTileIdQuery,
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
      validate: () => {
        const { targetTileId, villageId } = event;

        const errors: string[] = [];

        const targetVillageInfo = database.selectObject({
          sql: selectFriendlyMovementTargetQuery,
          bind: {
            $target_tile_id: targetTileId,
            $village_id: villageId,
            $player_id: PLAYER_ID,
          },
          schema: troopTargetRowSchema,
        });

        if (targetVillageInfo?.owning_village_id === null) {
          errors.push(
            'Reinforcements and relocations can only be sent to your own villages or oases',
          );
        } else if (targetVillageInfo) {
          if (
            targetVillageInfo.tile_id ===
            targetVillageInfo.current_village_tile_id
          ) {
            errors.push('Target tile cannot be the current village');
          }

          if (!targetVillageInfo.is_player_target) {
            errors.push('Target tile must belong to you');
          }
        } else {
          errors.push('Target tile does not exist');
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
    resolveReinforcementMovement,
  );
