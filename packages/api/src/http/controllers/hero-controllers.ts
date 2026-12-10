import { z } from 'zod';
import {
  calculateHeroAttributePoints,
  calculateHeroLevel,
} from '@pillage-first/game-assets/utils/hero';
import { getItemDefinition } from '@pillage-first/game-assets/utils/items';
import {
  heroInventoryEntryDtoSchema,
  heroLoadoutEntryDtoSchema,
  heroProductionUpdateDtoSchema,
} from '@pillage-first/types/dtos/hero';
import {
  heroResourceToProduceSchema,
  heroSchema,
} from '@pillage-first/types/models/hero';
import { heroAdventuresSchema } from '@pillage-first/types/models/hero-adventures';
import { heroLoadoutSlotSchema } from '@pillage-first/types/models/hero-loadout';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { tribeSchema } from '@pillage-first/types/models/tribe';
import { villageSchema } from '@pillage-first/types/models/village';
import { getPlayerHeroAdventureStateAt } from '../../utils/adventures';
import { createEvents } from '../../utils/create-event';
import {
  getHeroHealthStateAt,
  getNextHeroHealthRegenerationAt,
  updateHeroEquipmentBonuses,
  updateHeroResourceProductionEffects,
} from '../../utils/hero';
import { syncHeroAuctionState } from '../../utils/hero-auctions';
import { updateResourceSiteResourcesAt } from '../../utils/resource-site';
import { getVillageTileId } from '../../utils/village';
import { createController } from '../controller';
import {
  mapHero,
  mapHeroInventoryEntry,
  mapHeroLoadoutEntry,
} from './mappers/hero-mapper';
import {
  getHeroInventorySchema,
  getHeroLoadoutSchema,
  getHeroSchema,
} from './schemas/hero-schemas';

const heroAdventureVillageRowSchema = z.strictObject({
  health: z.number(),
  isHeroStationedInOwnVillage: z.coerce.boolean(),
  tileId: tileIdSchema,
  sourceTileId: tileIdSchema,
  villageId: villageSchema.shape.id,
});

const heroVillageRowSchema = z.strictObject({
  ...heroProductionUpdateDtoSchema.shape,
  villageId: villageSchema.shape.id,
});

export const getHero = createController('/me/hero', {
  summary: 'Get hero details',
  response: heroSchema,
})(({ database, context: { playerId } }) => {
  const row = database.selectObject({
    sql: `
        SELECT
          h.id,
          h.health,
          h.next_health_regeneration_at,
          servers.speed AS world_speed,
          h.experience,
          h.base_attack_power,
          h.health_regeneration,
          h.damage_reduction,
          h.experience_modifier,
          h.speed,
          h.village_id,
          home.tile_id AS home_tile_id,
          h.natarian_attack_bonus,
          h.attack_bonus,
          h.defence_bonus,
          h.resource_to_produce,
          hsa.attack_power,
          hsa.resource_production,
          hsa.attack_bonus,
          hsa.defence_bonus,
          (
            SELECT t.tile_id
            FROM troops t
              JOIN unit_ids ui ON t.unit_id = ui.id
              JOIN villages home ON home.id = h.village_id
            WHERE ui.unit = 'HERO'
              AND t.source_tile_id = home.tile_id
              AND t.amount > 0
            LIMIT 1
          ) AS stationed_tile_id,
          CASE WHEN e.id IS NULL THEN NULL
            WHEN e.type = 'troopMovementAdventure'
              OR json_extract(e.meta, '$.originalMovementType') = 'troopMovementAdventure'
            THEN 'adventure' ELSE 'travel' END AS movement_type,
          CASE WHEN e.type = 'troopMovementAdventure'
            THEN e.resolves_at + e.duration ELSE e.resolves_at END AS movement_ends_at
        FROM
          heroes h
            CROSS JOIN servers
            JOIN villages home ON home.id = h.village_id
            JOIN
            hero_selectable_attributes hsa ON h.id = hsa.hero_id
            LEFT JOIN events e ON e.id = (
              SELECT movement.id
              FROM events movement
                JOIN villages v ON v.id = movement.village_id
              WHERE v.player_id = h.player_id
                AND movement.type LIKE 'troopMovement%'
                AND EXISTS (
                  SELECT 1 FROM jsonb_each(movement.meta, '$.troops') troop
                  WHERE json_extract(troop.value, '$.unitId') = 'HERO'
                    AND json_extract(troop.value, '$.amount') > 0
                )
              ORDER BY movement.resolves_at
              LIMIT 1
            )
        WHERE
          h.player_id = $player_id;
      `,
    bind: { $player_id: playerId },
    schema: getHeroSchema,
  })!;

  return mapHero(row);
});

export const getHeroLoadout = createController('/me/hero/equipped-items', {
  summary: 'Get hero loadout',
  response: z.array(heroLoadoutEntryDtoSchema),
})(({ database, context: { playerId } }) => {
  const rows = database.selectObjects({
    sql: `
      SELECT slot, item_id, amount
      FROM
        hero_equipped_items
      WHERE
        hero_id = (
          SELECT id
          FROM
            heroes
          WHERE player_id = $player_id
          )
    `,
    bind: { $player_id: playerId },
    schema: getHeroLoadoutSchema,
  });

  return rows.map(mapHeroLoadoutEntry);
});

export const getHeroInventory = createController('/me/hero/inventory', {
  summary: 'Get hero inventory',
  response: z.array(heroInventoryEntryDtoSchema),
})(({ database, context: { playerId } }) => {
  const heroId = syncHeroAuctionState(database, playerId, Date.now());

  const rows = database.selectObjects({
    sql: `
      SELECT i.item_id, i.amount
      FROM
        hero_inventory i
      WHERE
        i.hero_id = $hero_id
    `,
    bind: {
      $hero_id: heroId,
    },
    schema: getHeroInventorySchema,
  });

  return rows.map(mapHeroInventoryEntry);
});

export const getHeroAdventures = createController('/me/hero/adventures', {
  summary: 'Get hero adventures',
  response: heroAdventuresSchema,
})(({ database, context: { playerId } }) => {
  const { available, completed, nextAvailableAt } =
    getPlayerHeroAdventureStateAt(database, Date.now(), playerId);

  return heroAdventuresSchema.parse({
    available,
    completed,
    nextAvailableAt,
  });
});

export const startHeroAdventure = createController(
  '/me/hero/adventures',
  'post',
  {
    summary: 'Start hero adventure',
  },
)(({ database, context: { playerId } }) => {
  const {
    health,
    isHeroStationedInOwnVillage,
    tileId,
    sourceTileId,
    villageId,
  } = database.selectObject({
    sql: `
      SELECT
        h.health,
        t.tile_id = v.tile_id
          AND t.source_tile_id = v.tile_id
          AND t.amount > 0
          AS isHeroStationedInOwnVillage,
        t.tile_id AS tileId,
        t.source_tile_id AS sourceTileId,
        v.id AS villageId
      FROM
        heroes h
          JOIN unit_ids ui ON ui.unit = 'HERO'
          JOIN troops t ON t.unit_id = ui.id
          JOIN villages v ON v.tile_id = t.tile_id
          AND v.player_id = h.player_id
      WHERE
        h.player_id = $player_id
      LIMIT 1;
    `,
    bind: { $player_id: playerId },
    schema: heroAdventureVillageRowSchema,
  })!;

  if (health <= 0) {
    throw new Error('Hero is dead');
  }

  if (!isHeroStationedInOwnVillage) {
    throw new Error('Hero is not stationed in his home village');
  }

  const adventureTargetTileId = database.selectValue({
    sql: 'SELECT id FROM tiles WHERE x = 0 AND y = 0;',
    schema: tileIdSchema,
  })!;

  createEvents<'troopMovementAdventure'>(database, {
    type: 'troopMovementAdventure',
    villageId,
    originTileId: tileId,
    targetTileId: adventureTargetTileId,
    troops: [
      {
        unitId: 'HERO',
        amount: 1,
        tileId,
        sourceTileId,
      },
    ],
  });
});

export const changeHeroAttributes = createController(
  '/me/hero/attributes',
  'patch',
  {
    summary: 'Change hero attributes',
    requestBody: z.strictObject({
      attackPower: z.number().int().min(0).max(100),
      resourceProduction: z.number().int().min(0).max(100),
      attackBonus: z.number().int().min(0).max(100),
      defenceBonus: z.number().int().min(0).max(100),
    }),
    response: heroProductionUpdateDtoSchema,
  },
)(
  ({
    database,
    context: { playerId },
    body: { attackPower, resourceProduction, attackBonus, defenceBonus },
  }) => {
    const { villageId, tileId, villageSlug } = database.selectObject({
      sql: `
        SELECT v.id AS villageId, v.tile_id AS tileId, v.slug AS villageSlug
        FROM heroes h
        JOIN villages v ON v.id = h.village_id
        WHERE h.player_id = $player_id
      `,
      bind: { $player_id: playerId },
      schema: heroVillageRowSchema,
    })!;

    database.transaction(() => {
      const hero = database.selectObject({
        sql: `
          SELECT h.id, h.experience, ti.tribe,
            hsa.attack_power AS attackPower,
            hsa.resource_production AS resourceProduction,
            hsa.attack_bonus AS attackBonus,
            hsa.defence_bonus AS defenceBonus
          FROM
            heroes h
              JOIN hero_selectable_attributes hsa ON hsa.hero_id = h.id
              JOIN players p ON h.player_id = p.id
              JOIN tribe_ids ti ON p.tribe_id = ti.id
          WHERE
            p.id = $player_id
        `,
        bind: { $player_id: playerId },
        schema: z.strictObject({
          id: z.number(),
          tribe: tribeSchema,
          experience: z.number(),
          attackPower: z.number(),
          resourceProduction: z.number(),
          attackBonus: z.number(),
          defenceBonus: z.number(),
        }),
      })!;

      const { level } = calculateHeroLevel(hero.experience);

      const spentPoints =
        attackPower + resourceProduction + attackBonus + defenceBonus;

      if (spentPoints > calculateHeroAttributePoints(level)) {
        throw new Error('Not enough hero attribute points');
      }

      if (
        attackPower < hero.attackPower ||
        resourceProduction < hero.resourceProduction ||
        attackBonus < hero.attackBonus ||
        defenceBonus < hero.defenceBonus
      ) {
        throw new Error('Hero attribute points cannot be decreased');
      }

      database.exec({
        sql: `
          UPDATE hero_selectable_attributes
          SET
            attack_power = $attackPower,
            resource_production = $resourceProduction,
            attack_bonus = $attackBonus,
            defence_bonus = $defenceBonus
          WHERE
            hero_id = $hero_id
        `,
        bind: {
          $hero_id: hero.id,
          $attackPower: attackPower,
          $resourceProduction: resourceProduction,
          $attackBonus: attackBonus,
          $defenceBonus: defenceBonus,
        },
      });

      const strengthPerPoint = hero.tribe.toLowerCase() === 'romans' ? 100 : 80;
      const initialStrength = hero.tribe.toLowerCase() === 'romans' ? 100 : 80;

      updateResourceSiteResourcesAt(database, tileId, Date.now());

      database.exec({
        sql: `
          UPDATE heroes
          SET
            base_attack_power = $initialStrength + ($strengthPerPoint * $attackPower),
            attack_bonus = $attackBonus * 2, -- 0.2% * 10 (stored as integer)
            defence_bonus = $defenceBonus * 2
          WHERE
            id = $hero_id
        `,
        bind: {
          $hero_id: hero.id,
          $initialStrength: initialStrength,
          $strengthPerPoint: strengthPerPoint,
          $attackPower: attackPower,
          $attackBonus: attackBonus,
          $defenceBonus: defenceBonus,
        },
      });

      updateHeroEquipmentBonuses(database, hero.id);

      const resourceToProduce = database.selectValue({
        sql: 'SELECT resource_to_produce FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: heroResourceToProduceSchema,
      })!;

      updateHeroResourceProductionEffects({
        database,
        villageId,
        tribe: hero.tribe,
        resourceProduction,
        resourceToProduce,
      });
    });

    return { tileId, villageSlug };
  },
);

export const changeHeroResourceToProduce = createController(
  '/me/hero/resource-to-produce',
  'patch',
  {
    summary: 'Change hero resource to produce',
    requestBody: z.strictObject({
      resource: heroResourceToProduceSchema,
    }),
    response: heroProductionUpdateDtoSchema,
  },
)(({ database, context: { playerId }, body: { resource } }) => {
  const { villageId, tileId, villageSlug } = database.selectObject({
    sql: `
      SELECT v.id AS villageId, v.tile_id AS tileId, v.slug AS villageSlug
      FROM heroes h
      JOIN villages v ON v.id = h.village_id
      WHERE h.player_id = $player_id
    `,
    bind: { $player_id: playerId },
    schema: heroVillageRowSchema,
  })!;

  database.transaction(() => {
    database.exec({
      sql: `
        UPDATE heroes
        SET
          resource_to_produce = $resource
        WHERE
          player_id = $player_id
      `,
      bind: {
        $player_id: playerId,
        $resource: resource,
      },
    });

    const hero = database.selectObject({
      sql: `
        SELECT hsa.resource_production, ti.tribe
        FROM
          hero_selectable_attributes hsa
            JOIN heroes h ON hsa.hero_id = h.id
            JOIN players p ON h.player_id = p.id
            JOIN tribe_ids ti ON p.tribe_id = ti.id
        WHERE
          p.id = $player_id
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        resource_production: z.number(),
        tribe: tribeSchema,
      }),
    })!;

    updateResourceSiteResourcesAt(database, tileId, Date.now());

    updateHeroResourceProductionEffects({
      database,
      villageId,
      tribe: hero.tribe,
      resourceProduction: hero.resource_production,
      resourceToProduce: resource,
    });
  });

  return { tileId, villageSlug };
});

export const equipHeroItem = createController(
  '/me/hero/equipped-items',
  'patch',
  {
    summary: 'Equip hero item',
    requestBody: z.strictObject({
      itemId: z.number(),
      slot: heroLoadoutSlotSchema,
      amount: z.number(),
    }),
  },
)(({ database, context: { playerId }, body: { itemId, slot, amount } }) => {
  database.transaction(() => {
    const heroId = database.selectValue({
      sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
      bind: { $player_id: playerId },
      schema: z.number(),
    })!;

    // 1. Get currently equipped item in this slot (if any)
    const currentlyEquipped = database.selectObject({
      sql: 'SELECT item_id, amount FROM hero_equipped_items WHERE hero_id = $hero_id AND slot = $slot',
      bind: { $hero_id: heroId, $slot: slot },
      schema: z.strictObject({ item_id: z.number(), amount: z.number() }),
    });

    if (currentlyEquipped && currentlyEquipped.item_id !== itemId) {
      // If a DIFFERENT item is there, move it back to inventory
      database.exec({
        sql: `
          INSERT INTO
            hero_inventory (hero_id, item_id, amount)
          VALUES
            ($hero_id, $equippedItemId, $equippedAmount)
          ON CONFLICT(hero_id, item_id) DO UPDATE SET
            amount = amount + EXCLUDED.amount
        `,
        bind: {
          $hero_id: heroId,
          $equippedItemId: String(currentlyEquipped.item_id),
          $equippedAmount: currentlyEquipped.amount,
        },
      });

      // Remove effects of replaced item
      database.exec({
        sql: "DELETE FROM effects WHERE source_specifier = $itemId AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero')",
        bind: { $itemId: currentlyEquipped.item_id },
      });

      // Remove from equipped
      database.exec({
        sql: 'DELETE FROM hero_equipped_items WHERE hero_id = $hero_id AND slot = $slot',
        bind: { $hero_id: heroId, $slot: slot },
      });
    }

    // 2. Remove new item from inventory
    database.exec({
      sql: `
        DELETE
        FROM
          hero_inventory
        WHERE
          hero_id = $hero_id
          AND item_id = $itemId
          AND amount = $amount
      `,
      bind: { $hero_id: heroId, $itemId: itemId, $amount: amount },
    });

    database.exec({
      sql: `
        UPDATE hero_inventory
        SET
          amount = amount - $amount
        WHERE
          hero_id = $hero_id
          AND item_id = $itemId
          AND amount > $amount
      `,
      bind: { $hero_id: heroId, $itemId: itemId, $amount: amount },
    });

    // 3. Equip the new item
    database.exec({
      sql: `
        INSERT INTO
          hero_equipped_items (hero_id, slot, item_id, amount)
        VALUES
          ($hero_id, $slot, $itemId, $amount)
        ON CONFLICT(hero_id, slot) DO UPDATE SET
          amount = amount + EXCLUDED.amount
      `,
      bind: { $hero_id: heroId, $slot: slot, $itemId: itemId, $amount: amount },
    });

    // 4. Handle effects of newly equipped item
    const itemDef = getItemDefinition(itemId);

    if (itemDef.effects) {
      const tileId = database.selectValue({
        sql: 'SELECT tile_id FROM villages WHERE player_id = $player_id LIMIT 1',
        bind: { $player_id: playerId },
        schema: villageSchema.shape.tileId,
      });

      database.exec({
        sql: `
          INSERT INTO effects (
            effect_id,
            value,
            type_id,
            scope_id,
            source_id,
            tile_id,
            source_specifier
          )
          SELECT
            effect_ids.id,
            json_extract(effect.value, '$.value'),
            effect_type_ids.id,
            effect_scope_ids.id,
            effect_source_ids.id,
            CASE
              WHEN json_extract(effect.value, '$.scope') = 'village'
                THEN $tile_id
              ELSE NULL
            END,
            $source_specifier
          FROM
            json_each($effects) AS effect
            JOIN effect_ids
              ON effect_ids.effect = json_extract(effect.value, '$.id')
            JOIN effect_type_ids
              ON effect_type_ids.type = json_extract(effect.value, '$.type')
            JOIN effect_scope_ids
              ON effect_scope_ids.scope = json_extract(effect.value, '$.scope')
            JOIN effect_source_ids
              ON effect_source_ids.source = 'hero';
        `,
        bind: {
          $effects: JSON.stringify(itemDef.effects),
          $tile_id: tileId ?? null,
          $source_specifier: itemId,
        },
      });
    }

    updateHeroEquipmentBonuses(database, heroId);
  });
});

export const unequipHeroItem = createController(
  '/me/hero/equipped-items/:slot',
  'delete',
  {
    summary: 'Unequip hero item',
    requestParams: {
      path: z.strictObject({
        slot: heroLoadoutSlotSchema,
      }),
    },
  },
)(({ database, context: { playerId }, path: { slot } }) => {
  database.transaction(() => {
    const heroId = database.selectValue({
      sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
      bind: { $player_id: playerId },
      schema: z.number(),
    })!;

    const equipped = database.selectObject({
      sql: 'SELECT item_id, amount FROM hero_equipped_items WHERE hero_id = $hero_id AND slot = $slot',
      bind: { $hero_id: heroId, $slot: slot },
      schema: z.strictObject({ item_id: z.number(), amount: z.number() }),
    });

    if (equipped) {
      // Move to inventory
      database.exec({
        sql: `
          INSERT INTO
            hero_inventory (hero_id, item_id, amount)
          VALUES
            ($hero_id, $itemId, $amount)
          ON CONFLICT(hero_id, item_id) DO UPDATE SET
            amount = amount + EXCLUDED.amount
        `,
        bind: {
          $hero_id: heroId,
          $itemId: equipped.item_id,
          $amount: equipped.amount,
        },
      });

      // Remove effects
      database.exec({
        sql: "DELETE FROM effects WHERE source_specifier = $itemId AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero')",
        bind: { $itemId: equipped.item_id },
      });

      // Remove from equipped
      database.exec({
        sql: 'DELETE FROM hero_equipped_items WHERE hero_id = $hero_id AND slot = $slot',
        bind: { $hero_id: heroId, $slot: slot },
      });

      updateHeroEquipmentBonuses(database, heroId);
    }
  });
});

export const useHeroItem = createController('/me/hero/item', 'post', {
  summary: 'Use hero item',
  requestBody: z.strictObject({
    itemId: z.number(),
    amount: z.number(),
  }),
})(({ database, context: { playerId }, body: { itemId, amount } }) => {
  database.transaction(() => {
    const heroId = database.selectValue({
      sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
      bind: { $player_id: playerId },
      schema: z.number(),
    })!;

    // Check inventory
    const inventoryAmount =
      database.selectValue({
        sql: 'SELECT amount FROM hero_inventory WHERE hero_id = $hero_id AND item_id = $itemId',
        bind: { $hero_id: heroId, $itemId: itemId },
        schema: z.number(),
      }) ?? 0;

    if (inventoryAmount < amount) {
      throw new Error('Not enough items in inventory');
    }

    let itemsToUse = amount;

    if (itemId === 1021) {
      // HEALING_POTION
      const now = Date.now();
      const { health, nextHealthRegenerationAt, interval } =
        getHeroHealthStateAt(database, heroId, now);

      const healthNeeded = 100 - health;

      if (healthNeeded <= 0) {
        return; // Already at full health
      }

      itemsToUse = Math.min(amount, healthNeeded);
      const nextHealth = health + itemsToUse;

      database.exec({
        sql: 'UPDATE heroes SET health = $health, next_health_regeneration_at = $next_at WHERE id = $hero_id',
        bind: {
          $hero_id: heroId,
          $health: nextHealth,
          $next_at: getNextHeroHealthRegenerationAt(
            nextHealth,
            nextHealthRegenerationAt,
            interval,
            now,
          ),
        },
      });
    } else if (itemId === 1022) {
      // BOOK_OF_WISDOM
      itemsToUse = 1;

      const hero = database.selectValue({
        sql: `
          SELECT ti.tribe
          FROM
            heroes h
              JOIN players p ON h.player_id = p.id
              JOIN tribe_ids ti ON p.tribe_id = ti.id
          WHERE
            h.id = $hero_id
        `,
        bind: { $hero_id: heroId },
        schema: tribeSchema,
      })!;

      const initialStrength = hero.toLowerCase() === 'romans' ? 100 : 80;

      const villageId = database.selectValue({
        sql: 'SELECT village_id FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.number(),
      })!;

      updateResourceSiteResourcesAt(
        database,
        getVillageTileId(database, villageId),
        Date.now(),
      );

      database.exec({
        sql: `
          UPDATE hero_selectable_attributes
          SET
            attack_power = 0,
            resource_production = 0,
            attack_bonus = 0,
            defence_bonus = 0
          WHERE
            hero_id = $hero_id
        `,
        bind: { $hero_id: heroId },
      });

      database.exec({
        sql: `
          UPDATE heroes
          SET
            base_attack_power = $initialStrength,
            attack_bonus = 0,
            defence_bonus = 0
          WHERE
            id = $hero_id
        `,
        bind: { $hero_id: heroId, $initialStrength: initialStrength },
      });

      updateHeroEquipmentBonuses(database, heroId);

      updateHeroResourceProductionEffects({
        database,
        villageId,
        tribe: hero,
        resourceProduction: 0,
        resourceToProduce: 'shared',
      });
    } else if (itemId === 1030) {
      // EXPERIENCE_SCROLL
      itemsToUse = 1;
      const experienceToAdd = 10 * amount; // 10 experience per scroll

      database.exec({
        sql: `
          UPDATE heroes
          SET
            experience = experience + CAST(ROUND($experienceToAdd * (1 + experience_modifier / 100.0)) AS INTEGER)
          WHERE
            id = $hero_id
        `,
        bind: { $hero_id: heroId, $experienceToAdd: experienceToAdd },
      });
    } else {
      throw new Error('Item effect not implemented');
    }

    // Remove used items from inventory
    if (inventoryAmount === itemsToUse) {
      database.exec({
        sql: 'DELETE FROM hero_inventory WHERE hero_id = $hero_id AND item_id = $itemId',
        bind: { $hero_id: heroId, $itemId: String(itemId) },
      });
    } else {
      database.exec({
        sql: 'UPDATE hero_inventory SET amount = amount - $itemsUsed WHERE hero_id = $hero_id AND item_id = $itemId',
        bind: {
          $hero_id: heroId,
          $itemId: String(itemId),
          $itemsUsed: itemsToUse,
        },
      });
    }
  });
});
