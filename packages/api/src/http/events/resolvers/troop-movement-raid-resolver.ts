import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import {
  nullableVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';
import { calculateComputedEffect } from '@pillage-first/utils/game/calculate-computed-effect';
import { selectAllRelevantEffectsByIdQuery } from '../../../queries/effect-queries';
import { selectTargetVillageIdByTileIdQuery } from '../../../queries/troop-movement-queries';
import { selectPlayerVillageIdByTileIdQuery } from '../../../queries/village-queries';
import {
  movementCreation,
  resolveNoCombatOffensiveMovement,
} from '../../../utils/troop-movements';
import { apiEffectsJsonSchema } from '../../../utils/zod/effect-schemas';
import { defineEventResolver, type Resolver } from '../resolver';

const resolveRaidMovement: Resolver<GameEvent<'troopMovementRaid'>> = (
  database,
  args,
  createEvents,
) => {
  const { villageId, resolvesAt, troops, originTileId, targetTileId } = args;

  let crannyCapacity = 0;

  const targetVillageId =
    database.selectValue({
      sql: selectTargetVillageIdByTileIdQuery,
      bind: { $target_tile_id: targetTileId },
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

  const loot = resolveNoCombatOffensiveMovement(
    database,
    args,
    targetVillageId,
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
  movementCreation,
  resolveRaidMovement,
);
