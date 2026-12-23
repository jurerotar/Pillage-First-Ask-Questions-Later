import { adventureLootTable } from '@pillage-first/game-assets/loot-tables';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { calculateAdventureHealthLoss } from '@pillage-first/game-assets/utils/adventures';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { heroSchema } from '@pillage-first/types/models/hero';
import { rollLootTable } from '@pillage-first/utils/loot-table';
import {
  insertHeroItemIntoHeroInventoryQuery,
  selectHeroIdByPlayerIdQuery,
} from '../../../queries/hero-queries';
import {
  decrementHeroAdventurePointsQuery,
  selectAdventureHeroIsHomeQuery,
  selectHeroAdventureContextByVillageIdQuery,
  selectMovementTargetExistsQuery,
  updateCompletedHeroAdventuresByHeroIdQuery,
  updateHeroAfterAdventureByHeroIdQuery,
} from '../../../queries/troop-movement-queries';
import {
  calculateAdventureDuration,
  getPlayerHeroAdventureStateAt,
  materializeHeroAdventurePointsAt,
} from '../../../utils/adventures';
import {
  getHeroHealthStateAt,
  getNextHeroHealthRegenerationAt,
  onHeroDeath,
} from '../../../utils/hero';
import { assessAdventureCountQuestCompletion } from '../../../utils/quests';
import { insertAdventureReport } from '../../../utils/report';
import {
  getMovementDuration,
  validateTroopDeparture,
} from '../../../utils/troop-movements';
import { removeTroops } from '../../../utils/troops';
import { getVillagePlayerId } from '../../../utils/village';
import { coercedBooleanSchema } from '../../../utils/zod/primitive-schemas';
import { heroAdventureContextRowSchema } from '../../../utils/zod/troop-movement-schemas';
import { defineEventResolver, type Resolver } from '../resolver';

const resolveAdventureMovement: Resolver<
  GameEvent<'troopMovementAdventure'>
> = (database, args, createEvents) => {
  const { villageId, resolvesAt, originTileId, targetTileId, troops } = args;

  const { heroId, playerId, damageReduction, adventureId } =
    database.selectObject({
      sql: selectHeroAdventureContextByVillageIdQuery,
      bind: { $village_id: villageId },
      schema: heroAdventureContextRowSchema,
    })!;

  const {
    health: healthBefore,
    nextHealthRegenerationAt,
    interval,
  } = getHeroHealthStateAt(database, heroId, resolvesAt);

  const healthAfter = Math.max(
    0,
    healthBefore - calculateAdventureHealthLoss(damageReduction),
  );

  database.exec({
    sql: updateHeroAfterAdventureByHeroIdQuery,
    bind: {
      $hero_id: heroId,
      $health: healthAfter,
      $next_health_regeneration_at: getNextHeroHealthRegenerationAt(
        healthAfter,
        nextHealthRegenerationAt,
        interval,
        resolvesAt,
      ),
    },
  });

  const adventureLoot =
    healthAfter > 0 ? rollLootTable(adventureLootTable) : null;

  if (adventureLoot) {
    database.exec({
      sql: insertHeroItemIntoHeroInventoryQuery,
      bind: {
        $village_id: villageId,
        $item_id: adventureLoot.itemId,
        $amount: adventureLoot.amount,
      },
    });
  }

  insertAdventureReport(database, {
    villageId,
    timestamp: resolvesAt,
    adventureId,
    itemId: adventureLoot?.itemId ?? null,
    itemAmount: adventureLoot?.amount ?? null,
    healthBefore,
    healthAfter,
  });

  if (healthAfter === 0) {
    onHeroDeath(database, resolvesAt);

    return {
      affectedVillageIds: [villageId],
      affectedTileIds: [originTileId],
    };
  }

  database.exec({
    sql: updateCompletedHeroAdventuresByHeroIdQuery,
    bind: { $hero_id: heroId },
  });

  assessAdventureCountQuestCompletion(database, resolvesAt, playerId);

  createEvents<'troopMovementReturn'>(database, {
    villageId,
    originTileId: targetTileId,
    startsAt: resolvesAt,
    targetTileId: originTileId,
    type: 'troopMovementReturn',
    originalMovementType: 'troopMovementAdventure',
    troops,
  });

  return {
    affectedVillageIds: [villageId],
    affectedTileIds: [originTileId, targetTileId],
  };
};

export const adventureMovementResolver =
  defineEventResolver<'troopMovementAdventure'>(
    (database, event) => ({
      validate: (now) => {
        const { available: adventurePoints } = getPlayerHeroAdventureStateAt(
          database,
          now,
          getVillagePlayerId(database, event.villageId),
        );

        const errors: string[] = [];

        if (adventurePoints === 0) {
          errors.push('No adventure points available');
        }

        const isHeroHome = database.selectValue({
          sql: selectAdventureHeroIsHomeQuery,
          bind: { $player_id: PLAYER_ID },
          schema: coercedBooleanSchema,
        });

        if (!isHeroHome) {
          errors.push('Hero is not stationed in his home village');
        }

        const tileExists = database.selectValue({
          sql: selectMovementTargetExistsQuery,
          bind: { $target_tile_id: event.targetTileId },
          schema: coercedBooleanSchema,
        });

        if (!tileExists) {
          errors.push('Target tile does not exist');
        }

        if (errors.length === 0) {
          errors.push(...validateTroopDeparture(database, event));
        }

        return errors;
      },
      duration: () => {
        return getMovementDuration(database, () => {
          return calculateAdventureDuration(database, false);
        });
      },
      afterInsert: (_startsAt, now) => {
        const heroId = database.selectValue({
          sql: selectHeroIdByPlayerIdQuery,
          bind: {
            $player_id: PLAYER_ID,
          },
          schema: heroSchema.shape.id,
        })!;

        const { available } = materializeHeroAdventurePointsAt(
          database,
          heroId,
          now,
        );

        if (available <= 0) {
          throw new Error('No adventure points available');
        }

        database.exec({
          sql: decrementHeroAdventurePointsQuery,
          bind: {
            $hero_id: heroId,
            $now: now,
          },
        });

        const { originTileId, troops } = event;

        removeTroops(database, originTileId, originTileId, troops);
      },
    }),
    resolveAdventureMovement,
  );
