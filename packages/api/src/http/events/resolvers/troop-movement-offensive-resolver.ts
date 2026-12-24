import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { calculateTotalCarryCapacity } from '@pillage-first/game-assets/utils/troops';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import {
  nullableVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';
import { calculateComputedEffect } from '@pillage-first/utils/game/calculate-computed-effect';
import { selectAllRelevantEffectsByIdQuery } from '../../../queries/effect-queries';
import {
  selectMovementTargetExistsQuery,
  selectMovementTargetIsVillageOrOasisQuery,
} from '../../../queries/troop-movement-queries';
import {
  selectPlayerVillageIdByTileIdQuery,
  selectVillageIdByTileIdQuery,
} from '../../../queries/village-queries';
import { stealResourcesFromTarget } from '../../../utils/combat';
import { scheduleOasisRepopulation } from '../../../utils/oasis';
import {
  getMovementDuration,
  getTravelDuration,
  validateTroopDeparture,
} from '../../../utils/troop-movements';
import { removeTroops } from '../../../utils/troops';
import { apiEffectsJsonSchema } from '../../../utils/zod/effect-schemas';
import { coercedBooleanSchema } from '../../../utils/zod/primitive-schemas';
import { defineEventResolver, type Resolver } from '../resolver';

type OffensiveMovementType = 'troopMovementAttack' | 'troopMovementRaid';

const resolveOffensiveMovement: Resolver<GameEvent<OffensiveMovementType>> = (
  database,
  args,
  createEvents,
) => {
  const { villageId, resolvesAt, troops, originTileId, targetTileId } = args;

  let crannyCapacity = 0;

  const targetVillageId =
    database.selectValue({
      sql: selectVillageIdByTileIdQuery,
      bind: { $tile_id: targetTileId },
      schema: nullableVillageIdSchema,
    }) ?? null;

  if (targetVillageId !== null) {
    const effects = database.selectValue({
      sql: selectAllRelevantEffectsByIdQuery,
      bind: {
        $effect_id: 'crannyCapacity',
        $village_id: targetVillageId,
      },
      schema: apiEffectsJsonSchema,
    })!;

    if (effects.some(({ type }) => type === 'base')) {
      const { total } = calculateComputedEffect(
        'crannyCapacity',
        effects,
        targetTileId,
      );

      crannyCapacity = total;
    }
  }

  const loot = stealResourcesFromTarget(
    database,
    targetVillageId,
    targetTileId,
    resolvesAt,
    calculateTotalCarryCapacity(troops),
    crannyCapacity,
  );

  if (targetVillageId === null) {
    scheduleOasisRepopulation(
      createEvents,
      database,
      targetTileId,
      resolvesAt,
      'clear',
    );
  }

  createEvents<'troopMovementReturn'>(database, {
    villageId,
    troops,
    startsAt: resolvesAt,
    targetTileId: originTileId,
    originTileId: targetTileId,
    type: 'troopMovementReturn',
    originalMovementType: args.type,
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

export const offensiveMovementResolver =
  defineEventResolver<OffensiveMovementType>(
    (database, event) => ({
      validate: () => {
        const { targetTileId } = event;

        const tileExists = database.selectValue({
          sql: selectMovementTargetExistsQuery,
          bind: { $target_tile_id: targetTileId },
          schema: coercedBooleanSchema,
        });

        const errors = tileExists ? [] : ['Target tile does not exist'];

        const isVillageOrOasis = database.selectValue({
          sql: selectMovementTargetIsVillageOrOasisQuery,
          bind: { $target_tile_id: targetTileId },
          schema: coercedBooleanSchema,
        });

        if (!isVillageOrOasis) {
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
    resolveOffensiveMovement,
  );
