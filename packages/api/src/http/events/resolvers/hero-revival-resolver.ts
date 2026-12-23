import { z } from 'zod';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import {
  calculateHeroLevel,
  calculateHeroRevivalCost,
  calculateHeroRevivalTime,
} from '@pillage-first/game-assets/utils/hero';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { heroSchema } from '@pillage-first/types/models/hero';
import { speedSchema } from '@pillage-first/types/models/server';
import { playableTribeSchema } from '@pillage-first/types/models/tribe';
import { villageSchema } from '@pillage-first/types/models/village';
import { insertHeroEffectsQuery } from '../../../queries/effect-queries';
import { updateResourceSiteResourcesAt } from '../../../utils/resource-site';
import { addTroops } from '../../../utils/troops';
import { coercedBooleanSchema } from '../../../utils/zod/primitive-schemas';
import { defineEventResolver, type Resolver } from '../resolver';

const heroRevivalTribeRowSchema = z.strictObject({
  experience: heroSchema.shape.stats.shape.experience,
  tribe: playableTribeSchema,
});

const heroRevivalSpeedRowSchema = z.strictObject({
  experience: heroSchema.shape.stats.shape.experience,
  speed: speedSchema,
});

const heroVillageRowSchema = z.strictObject({
  villageId: villageSchema.shape.id,
  tileId: villageSchema.shape.tileId,
});

const resolveHeroRevival: Resolver<GameEvent<'heroRevival'>> = (
  database,
  args,
) => {
  const { resolvesAt } = args;

  const { villageId, tileId } = database.selectObject({
    sql: `
        SELECT
          villages.id AS villageId,
          villages.tile_id AS tileId
        FROM heroes
        JOIN villages ON heroes.village_id = villages.id
        WHERE heroes.player_id = $player_id;
      `,
    bind: {
      $player_id: PLAYER_ID,
    },
    schema: heroVillageRowSchema,
  })!;

  updateResourceSiteResourcesAt(database, tileId, resolvesAt);

  database.exec({
    sql: 'UPDATE heroes SET health = 100, next_health_regeneration_at = NULL WHERE player_id = $player_id;',
    bind: { $player_id: PLAYER_ID },
  });

  database.exec({
    sql: insertHeroEffectsQuery,
    bind: { $player_id: PLAYER_ID },
  });

  addTroops(database, tileId, tileId, { HERO: 1 });

  return {
    affectedVillageIds: [villageId],
    affectedTileIds: [tileId],
  };
};

export const heroRevivalResolver = defineEventResolver<'heroRevival'>(
  (database) => ({
    validate: () => {
      const isHeroAlive = database.selectValue({
        sql: 'SELECT health > 0 FROM heroes WHERE player_id = $player_id;',
        bind: { $player_id: PLAYER_ID },
        schema: coercedBooleanSchema,
      });

      if (isHeroAlive) {
        return ['Hero is already alive'];
      }

      const isReviving = database.selectValue({
        sql: "SELECT EXISTS(SELECT 1 FROM events WHERE type = 'heroRevival')",
        schema: coercedBooleanSchema,
      });

      if (isReviving) {
        return ['Hero is already being revived'];
      }

      return [];
    },
    cost: () => {
      const isFreeHeroReviveEnabled = database.selectValue({
        sql: 'SELECT is_free_hero_revive_enabled FROM developer_settings',
        schema: coercedBooleanSchema,
      });

      if (isFreeHeroReviveEnabled) {
        return [0, 0, 0, 0];
      }

      const { experience, tribe } = database.selectObject({
        sql: `
          SELECT
            h.experience,
            ti.tribe
          FROM
            heroes h
            JOIN players p ON h.player_id = p.id
            JOIN tribe_ids ti ON p.tribe_id = ti.id
          WHERE
            h.player_id = $player_id;
        `,
        bind: { $player_id: PLAYER_ID },
        schema: heroRevivalTribeRowSchema,
      })!;

      const { level } = calculateHeroLevel(experience);

      return calculateHeroRevivalCost(tribe, level);
    },
    duration: () => {
      const isInstantHeroReviveEnabled = database.selectValue({
        sql: 'SELECT is_instant_hero_revive_enabled FROM developer_settings',
        schema: coercedBooleanSchema,
      });

      if (isInstantHeroReviveEnabled) {
        return 0;
      }

      const { experience, speed } = database.selectObject({
        sql: `
          SELECT
            h.experience,
            s.speed
          FROM
            heroes h
            CROSS JOIN servers s
          WHERE
            h.player_id = $player_id;
        `,
        bind: { $player_id: PLAYER_ID },
        schema: heroRevivalSpeedRowSchema,
      })!;
      const { level } = calculateHeroLevel(experience);

      return calculateHeroRevivalTime(level) / speed;
    },
  }),
  resolveHeroRevival,
);
