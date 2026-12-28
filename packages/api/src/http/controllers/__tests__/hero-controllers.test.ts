import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
} from '@pillage-first/api/testing';
import { artifacts, silverItem } from '@pillage-first/game-assets/items';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { ANIMAL_CAGE_ITEM_ID } from '@pillage-first/game-assets/utils/hunters-lodge';
import {
  createTroopMovementAdventureEventMock,
  createTroopMovementReinforcementsEventMock,
  createTroopMovementReturnEventMock,
} from '@pillage-first/mocks/event';
import { effectIdSchema } from '@pillage-first/types/models/effect';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { villageSchema } from '@pillage-first/types/models/village';
import { insertEffectQuery } from '../../../queries/effect-queries';
import {
  addHeroInventoryItem,
  getHeroIdByPlayerId,
  getHeroInventoryAmount,
} from '../../../utils/hero';
import { insertEvents } from '../../../utils/insert-events';
import { resolveEvent } from '../../events/resolve-event';
import {
  changeHeroAttributes,
  changeHeroResourceToProduce,
  equipHeroItem,
  getHero,
  getHeroAdventures,
  getHeroInventory,
  getHeroLoadout,
  startHeroAdventure,
  unequipHeroItem,
  useHeroItem,
} from '../hero-controllers';
import { createControllerArgs } from './utils/controller-args';

describe('hero-controllers', () => {
  const playerId = PLAYER_ID;

  test('getHero reports adventure status with the full return time', async () => {
    using database = await prepareTestDatabase();

    database.exec({
      sql: 'DELETE FROM events;',
    });

    const home = getTestVillage(database);

    insertEvents(database, [
      createTroopMovementAdventureEventMock({
        villageId: home.id,
        originTileId: home.tileId,
        startsAt: 1000,
        duration: 1000,
        troops: { HERO: 1 },
      }),
    ]);

    const hero = getHero(
      database,
      createControllerArgs<'/me/hero'>({
        context: { playerId },
      }),
    );

    expect(hero.status).toStrictEqual({ type: 'adventure', endsAt: 3000 });
  });

  test('getHero reports adventure status during the return trip', async () => {
    using database = await prepareTestDatabase();

    database.exec({
      sql: 'DELETE FROM events;',
    });

    const home = getTestVillage(database);

    insertEvents(database, [
      createTroopMovementReturnEventMock({
        villageId: home.id,
        targetTileId: home.tileId,
        originalMovementType: 'troopMovementAdventure',
        startsAt: 1000,
        duration: 1000,
        troops: { HERO: 1 },
      }),
    ]);

    const hero = getHero(
      database,
      createControllerArgs<'/me/hero'>({
        context: { playerId },
      }),
    );

    expect(hero.status).toStrictEqual({ type: 'adventure', endsAt: 2000 });
  });

  test('getHero reports travel status while sending reinforcements', async () => {
    using database = await prepareTestDatabase();

    database.exec({
      sql: 'DELETE FROM events;',
    });

    const home = getTestVillage(database);

    insertEvents(database, [
      createTroopMovementReinforcementsEventMock({
        villageId: home.id,
        originTileId: home.tileId,
        startsAt: 1000,
        duration: 1000,
        troops: { HERO: 1 },
      }),
    ]);

    const hero = getHero(
      database,
      createControllerArgs<'/me/hero'>({
        context: { playerId },
      }),
    );

    expect(hero.status).toStrictEqual({ type: 'travel', endsAt: 2000 });
  });

  test('getHero reports dead status even with a remaining movement event', async () => {
    using database = await prepareTestDatabase();

    database.exec({
      sql: 'UPDATE heroes SET health = 0 WHERE player_id = $player_id;',
      bind: { $player_id: playerId },
    });

    const home = getTestVillage(database);

    insertEvents(database, [
      createTroopMovementAdventureEventMock({
        villageId: home.id,
        originTileId: home.tileId,
        startsAt: 1000,
        duration: 1000,
        troops: { HERO: 1 },
      }),
    ]);

    const hero = getHero(
      database,
      createControllerArgs<'/me/hero'>({
        context: { playerId },
      }),
    );

    expect(hero.status).toStrictEqual({ type: 'dead' });
  });

  test('getHero should return hero details', async () => {
    using database = await prepareTestDatabase();

    const hero = getHero(
      database,
      createControllerArgs<'/me/hero'>({
        context: { playerId },
      }),
    );

    expect(hero).toMatchObject({
      id: expect.any(Number),
      villageId: expect.any(Number),
      status: { type: 'stationed', tileId: expect.any(Number) },
      stats: expect.objectContaining({
        health: expect.any(Number),
        experience: expect.any(Number),
      }),
    });
  });

  test('getHeroLoadout should return equipped items', async () => {
    using database = await prepareTestDatabase();

    const loadout = getHeroLoadout(
      database,
      createControllerArgs<'/me/hero/equipped-items'>({
        context: { playerId },
      }),
    );

    const equippedItemCount = database.selectValue({
      sql: 'SELECT COUNT(*) FROM hero_equipped_items;',
      schema: z.number(),
    })!;

    expect(loadout).toHaveLength(equippedItemCount);
    expect(
      loadout.every(
        ({ itemId, slot, amount }) =>
          Number.isInteger(itemId) && typeof slot === 'string' && amount > 0,
      ),
    ).toBe(true);
  });

  test('getHeroInventory should return inventory items', async () => {
    using database = await prepareTestDatabase();

    const inventory = getHeroInventory(
      database,
      createControllerArgs<'/me/hero/inventory'>({
        context: { playerId },
      }),
    );

    const inventoryItemCount = database.selectValue({
      sql: `
        SELECT COUNT(*)
        FROM hero_inventory
        WHERE hero_id = (SELECT id FROM heroes WHERE player_id = $player_id);
      `,
      bind: { $player_id: playerId },
      schema: z.number(),
    })!;

    expect(inventory).toHaveLength(inventoryItemCount);
    expect(
      inventory.every(
        ({ id, amount }) => Number.isInteger(id) && Number.isInteger(amount),
      ),
    ).toBe(true);
  });

  test('getHeroInventory should complete expired auction sales before returning inventory', async () => {
    using database = await prepareTestDatabase();
    const heroId = database.selectValue({
      sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
      bind: { $player_id: playerId },
      schema: z.number(),
    })!;

    database.exec({
      sql: `
        INSERT INTO
          hero_auction_sell_listings (hero_id, item_id, amount, price, sells_at)
        VALUES
          ($hero_id, $item_id, $amount, $price, $sells_at);
      `,
      bind: {
        $hero_id: heroId,
        $item_id: 1022,
        $amount: 2,
        $price: 123,
        $sells_at: Date.now() - 1,
      },
    });

    const inventory = getHeroInventory(
      database,
      createControllerArgs<'/me/hero/inventory'>({
        context: { playerId },
      }),
    );

    const pendingSaleCount = database.selectValue({
      sql: 'SELECT COUNT(*) FROM hero_auction_sell_listings WHERE hero_id = $hero_id',
      bind: { $hero_id: heroId },
      schema: z.number(),
    })!;

    expect(inventory).toContainEqual({
      id: silverItem.id,
      amount: 123,
    });
    expect(pendingSaleCount).toBe(0);
  });

  test('getHeroAdventures should return adventures status', async () => {
    using database = await prepareTestDatabase();

    const adventures = getHeroAdventures(
      database,
      createControllerArgs<'/me/hero/adventures'>({
        context: { playerId },
      }),
    );

    expect(adventures).toMatchObject({
      available: expect.any(Number),
      completed: expect.any(Number),
      nextAvailableAt: expect.any(Number),
    });
  });

  test('startHeroAdventure should not duplicate a hero stationed in its home village', async () => {
    using database = await prepareTestDatabase();

    const homeVillage = database.selectObject({
      sql: `
        SELECT v.id, v.tile_id AS tileId
        FROM
          heroes h
            JOIN villages v ON v.id = h.village_id
        WHERE
          h.player_id = $player_id;
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tileId: villageSchema.shape.tileId,
      }),
    })!;

    database.exec({
      sql: `
        DELETE FROM troops
        WHERE unit_id = (
          SELECT id
          FROM unit_ids
          WHERE unit = 'HERO'
        );
      `,
    });

    database.exec({
      sql: `
        INSERT INTO troops (unit_id, amount, tile_id, source_tile_id)
        VALUES (
          (SELECT id FROM unit_ids WHERE unit = 'HERO'),
          1,
          $tile_id,
          $source_tile_id
        );
      `,
      bind: {
        $tile_id: homeVillage.tileId,
        $source_tile_id: homeVillage.tileId,
      },
    });

    database.exec({
      sql: `
        UPDATE hero_adventures
        SET available = 1
        WHERE hero_id = (
          SELECT id
          FROM heroes
          WHERE player_id = $player_id
        );
      `,
      bind: { $player_id: playerId },
    });

    startHeroAdventure(
      database,
      createControllerArgs<'/me/hero/adventures', 'post'>({
        context: { playerId },
      }),
    );

    const heroTroopCountWhileAdventuring = database.selectValue({
      sql: `
        SELECT COUNT(*)
        FROM troops t
        JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE ui.unit = 'HERO';
      `,
      schema: z.number(),
    })!;

    expect(heroTroopCountWhileAdventuring).toBe(0);

    const adventureEvent = database.selectObject({
      sql: `
        SELECT id, village_id AS villageId
        FROM events
        WHERE type = 'troopMovementAdventure';
      `,
      schema: z.strictObject({
        id: z.number(),
        villageId: z.number(),
      }),
    })!;

    expect(adventureEvent.villageId).toBe(homeVillage.id);

    resolveEvent(database, adventureEvent.id);

    const returnEventId = database.selectValue({
      sql: "SELECT id FROM events WHERE type = 'troopMovementReturn';",
      schema: z.number(),
    })!;

    resolveEvent(database, returnEventId);

    const heroTroops = database.selectObjects({
      sql: `
        SELECT
          t.amount,
          t.tile_id AS tileId,
          t.source_tile_id AS sourceTileId
        FROM
          troops t
            JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE
          ui.unit = 'HERO';
      `,
      schema: z.strictObject({
        amount: z.number(),
        tileId: tileIdSchema,
        sourceTileId: tileIdSchema,
      }),
    });

    expect(heroTroops).toStrictEqual([
      {
        amount: 1,
        tileId: homeVillage.tileId,
        sourceTileId: homeVillage.tileId,
      },
    ]);
  });

  test('getHero should report reinforcing status while reinforcing another village', async () => {
    using database = await prepareTestDatabase();

    const homeVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1;
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const reinforcedVillage = database.selectObject({
      sql: `
        WITH free_tile AS (
          SELECT id
          FROM tiles
          WHERE id != $home_tile_id
            AND id NOT IN (SELECT tile_id FROM villages)
          ORDER BY id
          LIMIT 1
        )
        INSERT INTO villages (name, slug, tile_id, player_id)
        VALUES (
          'Reinforced Village',
          'reinforced-village-test',
          (SELECT id FROM free_tile),
          $player_id
        )
        RETURNING id, tile_id;
      `,
      bind: {
        $home_tile_id: homeVillage.tile_id,
        $player_id: playerId,
      },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    database.exec({
      sql: "DELETE FROM troops WHERE unit_id = (SELECT id FROM unit_ids WHERE unit = 'HERO');",
    });

    database.exec({
      sql: `
        UPDATE heroes
        SET village_id = $village_id
        WHERE player_id = $player_id;
      `,
      bind: {
        $village_id: homeVillage.id,
        $player_id: playerId,
      },
    });

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES (
          $tile_id,
          $source_tile_id,
          (SELECT id FROM unit_ids WHERE unit = 'HERO'),
          1
        );
      `,
      bind: {
        $tile_id: reinforcedVillage.tile_id,
        $source_tile_id: homeVillage.tile_id,
      },
    });

    const hero = getHero(
      database,
      createControllerArgs<'/me/hero'>({
        context: { playerId },
      }),
    );

    expect(hero.villageId).toBe(homeVillage.id);
    expect(hero.status).toStrictEqual({
      type: 'reinforcing',
      tileId: reinforcedVillage.tile_id,
    });
  });

  test('startHeroAdventure should throw while hero is reinforcing another village', async () => {
    using database = await prepareTestDatabase();

    const homeVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1;
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const reinforcedVillage = database.selectObject({
      sql: `
        WITH free_tile AS (
          SELECT id
          FROM tiles
          WHERE id != $home_tile_id
            AND id NOT IN (SELECT tile_id FROM villages)
          ORDER BY id
          LIMIT 1
        )
        INSERT INTO villages (name, slug, tile_id, player_id)
        VALUES (
          'Reinforced Adventure Village',
          'reinforced-adventure-village-test',
          (SELECT id FROM free_tile),
          $player_id
        )
        RETURNING id, tile_id;
      `,
      bind: {
        $home_tile_id: homeVillage.tile_id,
        $player_id: playerId,
      },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    database.exec({
      sql: "DELETE FROM troops WHERE unit_id = (SELECT id FROM unit_ids WHERE unit = 'HERO');",
    });

    database.exec({
      sql: `
        UPDATE heroes
        SET village_id = $village_id, health = 100
        WHERE player_id = $player_id;
      `,
      bind: {
        $village_id: homeVillage.id,
        $player_id: playerId,
      },
    });

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES (
          $tile_id,
          $source_tile_id,
          (SELECT id FROM unit_ids WHERE unit = 'HERO'),
          1
        );
      `,
      bind: {
        $tile_id: reinforcedVillage.tile_id,
        $source_tile_id: homeVillage.tile_id,
      },
    });

    expect(() =>
      startHeroAdventure(
        database,
        createControllerArgs<'/me/hero/adventures', 'post'>({
          context: { playerId },
        }),
      ),
    ).toThrow('Hero is not stationed in his home village');
  });

  describe(changeHeroAttributes, () => {
    test.each([
      [
        'over budget',
        {
          attackPower: 1,
          resourceProduction: 4,
          attackBonus: 0,
          defenceBonus: 0,
        },
        'Not enough hero attribute points',
      ],
      [
        'redistributing saved points',
        {
          attackPower: 1,
          resourceProduction: 3,
          attackBonus: 0,
          defenceBonus: 0,
        },
        'Hero attribute points cannot be decreased',
      ],
      [
        'removing saved points',
        {
          attackPower: 0,
          resourceProduction: 0,
          attackBonus: 0,
          defenceBonus: 0,
        },
        'Hero attribute points cannot be decreased',
      ],
    ])('rejects %s without changing the hero', async (_label, body, error) => {
      using database = await prepareTestDatabase();

      database.exec({
        sql: 'UPDATE heroes SET experience = 0 WHERE player_id = $player_id',
        bind: { $player_id: playerId },
      });

      const args = createControllerArgs<'/me/hero', 'get'>({
        context: { playerId },
      });

      const before = getHero(database, args);

      expect(() =>
        changeHeroAttributes(
          database,
          createControllerArgs<'/me/hero/attributes', 'patch'>({
            context: { playerId },
            body,
          }),
        ),
      ).toThrow(error);
      expect(getHero(database, args)).toEqual(before);
    });

    test('accepts an unchanged allocation with no free points', async () => {
      using database = await prepareTestDatabase();
      const body = getHero(
        database,
        createControllerArgs<'/me/hero', 'get'>({
          context: { playerId },
        }),
      ).selectableAttributes;

      expect(() =>
        changeHeroAttributes(
          database,
          createControllerArgs<'/me/hero/attributes', 'patch'>({
            context: { playerId },
            body,
          }),
        ),
      ).not.toThrow();
    });

    test('should update hero attributes and base stats', async () => {
      using database = await prepareTestDatabase();

      // Level 24 grants exactly the 100 points allocated below.
      database.exec({
        sql: 'UPDATE heroes SET experience = 15000 WHERE player_id = $player_id',
        bind: { $player_id: playerId },
      });

      const result = changeHeroAttributes(
        database,
        createControllerArgs<'/me/hero/attributes', 'patch'>({
          context: { playerId },
          body: {
            attackPower: 10,
            resourceProduction: 20,
            attackBonus: 30,
            defenceBonus: 40,
          },
        }),
      );

      const village = database.selectObject({
        sql: `
          SELECT v.tile_id AS tileId, v.slug AS villageSlug
          FROM heroes h
          JOIN villages v ON v.id = h.village_id
          WHERE h.player_id = $player_id
        `,
        bind: { $player_id: playerId },
        schema: z.strictObject({
          tileId: villageSchema.shape.tileId,
          villageSlug: villageSchema.shape.slug,
        }),
      })!;

      expect(result).toStrictEqual(village);

      const heroSelectable = database.selectObject({
        sql: 'SELECT attack_power, resource_production, attack_bonus, defence_bonus FROM hero_selectable_attributes WHERE hero_id = (SELECT id FROM heroes WHERE player_id = $player_id)',
        bind: { $player_id: playerId },
        schema: z.strictObject({
          attack_power: z.number(),
          resource_production: z.number(),
          attack_bonus: z.number(),
          defence_bonus: z.number(),
        }),
      })!;

      expect(heroSelectable.attack_power).toBe(10);
      expect(heroSelectable.resource_production).toBe(20);
      expect(heroSelectable.attack_bonus).toBe(30);
      expect(heroSelectable.defence_bonus).toBe(40);

      const heroStats = database.selectObject({
        sql: 'SELECT base_attack_power, attack_bonus, defence_bonus FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.strictObject({
          base_attack_power: z.number(),
          attack_bonus: z.number(),
          defence_bonus: z.number(),
        }),
      })!;

      // Gauls (default mock player tribe) get 80 + (80 * 10) = 880 strength
      expect(heroStats.base_attack_power).toBe(880);
      // 30 * 2 = 60 (6.0%)
      expect(heroStats.attack_bonus).toBe(60);
      // 40 * 2 = 80 (8.0%)
      expect(heroStats.defence_bonus).toBe(80);

      const effects = database.selectObjects({
        sql: `
          SELECT ei.effect, e.value
          FROM effects e
          JOIN effect_ids ei ON e.effect_id = ei.id
          WHERE e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero') AND e.source_specifier = 0
        `,
        schema: z.strictObject({ effect: effectIdSchema, value: z.number() }),
      });

      // 9 (Others shared) * 20 points = 180
      expect(effects).toContainEqual({ effect: 'woodProduction', value: 180 });
      expect(effects).toContainEqual({ effect: 'clayProduction', value: 180 });
      expect(effects).toContainEqual({ effect: 'ironProduction', value: 180 });
      expect(effects).toContainEqual({ effect: 'wheatProduction', value: 180 });
    });
  });

  describe(equipHeroItem, () => {
    test('rejects equipping more items than the hero owns without changing the loadout', async () => {
      using database = await prepareTestDatabase();
      const heroId = getHeroIdByPlayerId(database, playerId);
      addHeroInventoryItem(database, heroId, ANIMAL_CAGE_ITEM_ID, 2);
      const equip = (amount: number) =>
        equipHeroItem(
          database,
          createControllerArgs<'/me/hero/equipped-items', 'patch'>({
            body: { itemId: ANIMAL_CAGE_ITEM_ID, slot: 'consumable', amount },
          }),
        );
      equip(1);
      expect(() => equip(2)).toThrow('Not enough items in inventory');
      expect(
        getHeroInventoryAmount(database, heroId, ANIMAL_CAGE_ITEM_ID),
      ).toBe(1);
      expect(
        getHeroLoadout(
          database,
          createControllerArgs<'/me/hero/equipped-items'>({}),
        ),
      ).toContainEqual({
        itemId: ANIMAL_CAGE_ITEM_ID,
        slot: 'consumable',
        amount: 1,
      });
    });

    test('should equip an item and remove it from inventory', async () => {
      using database = await prepareTestDatabase();

      const heroId = database.selectValue({
        sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.number(),
      })!;

      const itemId = 1011; // COMMON_HORSE
      const slot = 'horse';

      // Seed inventory
      database.exec({
        sql: 'INSERT INTO hero_inventory (hero_id, item_id, amount) VALUES ($hero_id, $itemId, 1)',
        bind: { $hero_id: heroId, $itemId: String(itemId) },
      });

      equipHeroItem(
        database,
        createControllerArgs<'/me/hero/equipped-items', 'patch'>({
          path: { playerId },
          body: { itemId, slot, amount: 1 },
        }),
      );

      // Verify equipped
      const equipped = database.selectObject({
        sql: 'SELECT item_id, amount FROM hero_equipped_items WHERE hero_id = $hero_id AND slot = $slot',
        bind: { $hero_id: heroId, $slot: slot },
        schema: z.strictObject({ item_id: z.number(), amount: z.number() }),
      });

      expect(equipped?.item_id).toBe(itemId);
      expect(equipped?.amount).toBe(1);

      // Verify removed from inventory
      const inventory = database.selectValue({
        sql: 'SELECT amount FROM hero_inventory WHERE hero_id = $hero_id AND item_id = $itemId',
        bind: { $hero_id: heroId, $itemId: String(itemId) },
        schema: z.number(),
      });

      expect(inventory).toBeUndefined();
    });

    test('should move existing item to inventory when equipping a different one', async () => {
      using database = await prepareTestDatabase();

      const heroId = database.selectValue({
        sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.number(),
      })!;

      const oldItemId = 1011; // COMMON_HORSE
      const newItemId = 1012; // UNCOMMON_HORSE
      const slot = 'horse';

      // Seed equipped
      database.exec({
        sql: 'INSERT INTO hero_equipped_items (hero_id, slot, item_id, amount) VALUES ($hero_id, $slot, $itemId, 1)',
        bind: { $hero_id: heroId, $slot: slot, $itemId: oldItemId },
      });

      // Seed inventory with new item
      database.exec({
        sql: 'INSERT INTO hero_inventory (hero_id, item_id, amount) VALUES ($hero_id, $itemId, 1)',
        bind: { $hero_id: heroId, $itemId: String(newItemId) },
      });

      equipHeroItem(
        database,
        createControllerArgs<'/me/hero/equipped-items', 'patch'>({
          path: { playerId },
          body: { itemId: newItemId, slot, amount: 1 },
        }),
      );

      // Verify new item equipped
      const equippedItemId = database.selectValue({
        sql: 'SELECT item_id FROM hero_equipped_items WHERE hero_id = $hero_id AND slot = $slot',
        bind: { $hero_id: heroId, $slot: slot },
        schema: z.number(),
      });

      expect(equippedItemId).toBe(newItemId);

      // Verify old item moved to inventory
      const inventoryOld = database.selectValue({
        sql: 'SELECT amount FROM hero_inventory WHERE hero_id = $hero_id AND item_id = $itemId',
        bind: { $hero_id: heroId, $itemId: String(oldItemId) },
        schema: z.number(),
      });

      expect(inventoryOld).toBe(1);
    });

    test('should add effects when equipping an item with effects', async () => {
      using database = await prepareTestDatabase();

      const heroId = database.selectValue({
        sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.number(),
      })!;

      const itemId = artifacts[0].id;
      const slot = 'consumable'; // Using consumable because non-equipable items can't be equipped, but for testing we use a valid slot

      // Seed inventory
      database.exec({
        sql: 'INSERT INTO hero_inventory (hero_id, item_id, amount) VALUES ($hero_id, $itemId, 1)',
        bind: { $hero_id: heroId, $itemId: String(itemId) },
      });

      equipHeroItem(
        database,
        createControllerArgs<'/me/hero/equipped-items', 'patch'>({
          path: { playerId },
          body: { itemId, slot, amount: 1 },
        }),
      );

      // Verify effects added
      const effectIds = database.selectValues({
        sql: "SELECT effect_id FROM effects WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero') AND source_specifier = $itemId",
        bind: { $itemId: itemId },
        schema: z.number(),
      });

      expect(effectIds.length).toBeGreaterThan(0);
    });

    test('should apply helmet experience modifier to gained experience', async () => {
      using database = await prepareTestDatabase();

      const heroId = database.selectValue({
        sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.number(),
      })!;

      const helmetItemId = 104_013; // RARE_HELMET
      const scrollItemId = 1030; // EXPERIENCE_SCROLL

      database.exec({
        sql: 'INSERT INTO hero_inventory (hero_id, item_id, amount) VALUES ($hero_id, $itemId, 1)',
        bind: { $hero_id: heroId, $itemId: String(helmetItemId) },
      });

      equipHeroItem(
        database,
        createControllerArgs<'/me/hero/equipped-items', 'patch'>({
          path: { playerId },
          body: { itemId: helmetItemId, slot: 'head', amount: 1 },
        }),
      );

      const experienceModifier = database.selectValue({
        sql: 'SELECT experience_modifier FROM heroes WHERE id = $hero_id',
        bind: { $hero_id: heroId },
        schema: z.number(),
      });

      expect(experienceModifier).toBe(15);

      database.exec({
        sql: 'INSERT INTO hero_inventory (hero_id, item_id, amount) VALUES ($hero_id, $itemId, 4)',
        bind: { $hero_id: heroId, $itemId: String(scrollItemId) },
      });

      useHeroItem(
        database,
        createControllerArgs<'/me/hero/item', 'post'>({
          context: { playerId },
          body: { itemId: scrollItemId, amount: 3 },
        }),
      );

      const experience = database.selectValue({
        sql: 'SELECT experience FROM heroes WHERE id = $hero_id',
        bind: { $hero_id: heroId },
        schema: z.number(),
      });

      expect(experience).toBe(35);
      expect(
        database.selectValue({
          sql: 'SELECT amount FROM hero_inventory WHERE hero_id = $id AND item_id = $item',
          bind: { $id: heroId, $item: scrollItemId },
          schema: z.number(),
        }),
      ).toBe(1);
    });

    test('should update health regeneration when equipping and unequipping leg guards', async () => {
      using database = await prepareTestDatabase();

      const heroId = database.selectValue({
        sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.number(),
      })!;

      const itemId = 104_033; // RARE_LEG_GUARDS

      database.exec({
        sql: 'INSERT INTO hero_inventory (hero_id, item_id, amount) VALUES ($hero_id, $itemId, 1)',
        bind: { $hero_id: heroId, $itemId: String(itemId) },
      });

      equipHeroItem(
        database,
        createControllerArgs<'/me/hero/equipped-items', 'patch'>({
          path: { playerId },
          body: { itemId, slot: 'legs', amount: 1 },
        }),
      );

      const equippedHealthRegeneration = database.selectValue({
        sql: 'SELECT health_regeneration FROM heroes WHERE id = $hero_id',
        bind: { $hero_id: heroId },
        schema: z.number(),
      });

      expect(equippedHealthRegeneration).toBe(40);

      unequipHeroItem(
        database,
        createControllerArgs<'/me/hero/equipped-items/:slot', 'delete'>({
          context: { playerId },
          path: { slot: 'legs' },
        }),
      );

      const unequippedHealthRegeneration = database.selectValue({
        sql: 'SELECT health_regeneration FROM heroes WHERE id = $hero_id',
        bind: { $hero_id: heroId },
        schema: z.number(),
      });

      expect(unequippedHealthRegeneration).toBe(10);
    });

    test('should allow multiple items for consumables slot', async () => {
      using database = await prepareTestDatabase();

      const heroId = database.selectValue({
        sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.number(),
      })!;

      const itemId = 1021; // HEALING_POTION
      const slot = 'consumable';

      // Seed inventory
      database.exec({
        sql: 'INSERT INTO hero_inventory (hero_id, item_id, amount) VALUES ($hero_id, $itemId, 10)',
        bind: { $hero_id: heroId, $itemId: String(itemId) },
      });

      // Equip 5
      equipHeroItem(
        database,
        createControllerArgs<'/me/hero/equipped-items', 'patch'>({
          path: { playerId },
          body: { itemId, slot, amount: 5 },
        }),
      );

      // Verify equipped
      let equipped = database.selectValue({
        sql: 'SELECT amount FROM hero_equipped_items WHERE hero_id = $hero_id AND slot = $slot',
        bind: { $hero_id: heroId, $slot: slot },
        schema: z.number(),
      });

      expect(equipped).toBe(5);

      // Equip another 3 of the SAME item
      equipHeroItem(
        database,
        createControllerArgs<'/me/hero/equipped-items', 'patch'>({
          path: { playerId },
          body: { itemId, slot, amount: 3 },
        }),
      );

      equipped = database.selectValue({
        sql: 'SELECT amount FROM hero_equipped_items WHERE hero_id = $hero_id AND slot = $slot',
        bind: { $hero_id: heroId, $slot: slot },
        schema: z.number(),
      });

      expect(equipped).toBe(8);

      // Verify inventory
      const inventory = database.selectValue({
        sql: 'SELECT amount FROM hero_inventory WHERE hero_id = $hero_id AND item_id = $itemId',
        bind: { $hero_id: heroId, $itemId: String(itemId) },
        schema: z.number(),
      });

      expect(inventory).toBe(2);
    });
  });

  describe(unequipHeroItem, () => {
    test('should unequip an item and move it to inventory', async () => {
      using database = await prepareTestDatabase();

      const heroId = database.selectValue({
        sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.number(),
      })!;

      const itemId = 1011; // COMMON_HORSE
      const slot = 'horse';

      // Seed equipped
      database.exec({
        sql: 'INSERT INTO hero_equipped_items (hero_id, slot, item_id, amount) VALUES ($hero_id, $slot, $itemId, 1)',
        bind: { $hero_id: heroId, $slot: slot, $itemId: itemId },
      });

      unequipHeroItem(
        database,
        createControllerArgs<'/me/hero/equipped-items/:slot', 'delete'>({
          context: { playerId },
          path: { slot: 'horse' },
        }),
      );

      // Verify unequipped
      const equippedItemId = database.selectValue({
        sql: 'SELECT item_id FROM hero_equipped_items WHERE hero_id = $hero_id AND slot = $slot',
        bind: { $hero_id: heroId, $slot: slot },
        schema: z.number(),
      });

      expect(equippedItemId).toBeUndefined();

      // Verify moved to inventory
      const inventory = database.selectValue({
        sql: 'SELECT amount FROM hero_inventory WHERE hero_id = $hero_id AND item_id = $itemId',
        bind: { $hero_id: heroId, $itemId: String(itemId) },
        schema: z.number(),
      });

      expect(inventory).toBe(1);
    });

    test('should remove effects when unequipping an item', async () => {
      using database = await prepareTestDatabase();

      const heroId = database.selectValue({
        sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.number(),
      })!;

      const itemId = 1001;
      const slot = 'consumable';

      // Seed equipped
      database.exec({
        sql: 'INSERT INTO hero_equipped_items (hero_id, slot, item_id, amount) VALUES ($hero_id, $slot, $itemId, 1)',
        bind: { $hero_id: heroId, $slot: slot, $itemId: itemId },
      });

      // Seed effects
      const effectId = database.selectValue({
        sql: 'SELECT id FROM effect_ids LIMIT 1',
        schema: z.number(),
      })!;

      database.exec({
        sql: insertEffectQuery,
        bind: {
          $effect_id: effectId,
          $value: 1,
          $type: 'bonus',
          $scope: 'kingdom',
          $source: 'hero',
          $tile_id: null,
          $source_specifier: itemId,
        },
      });

      unequipHeroItem(
        database,
        createControllerArgs<'/me/hero/equipped-items/:slot', 'delete'>({
          context: { playerId },
          path: { slot },
        }),
      );

      // Verify effects removed
      const effectIds = database.selectValues({
        sql: "SELECT effect_id FROM effects WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero') AND source_specifier = $itemId",
        bind: { $itemId: itemId },
        schema: z.number(),
      });

      expect(effectIds).toHaveLength(0);
    });
  });

  describe(useHeroItem, () => {
    test('should use healing potion and increase health', async () => {
      using database = await prepareTestDatabase();

      const heroId = database.selectValue({
        sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.number(),
      })!;

      // Set health to 50
      database.exec({
        sql: 'UPDATE heroes SET health = 50 WHERE id = $hero_id',
        bind: { $hero_id: heroId },
      });

      const itemId = 1021; // HEALING_POTION
      const amount = 20;

      // Seed inventory
      database.exec({
        sql: 'INSERT INTO hero_inventory (hero_id, item_id, amount) VALUES ($hero_id, $itemId, 30)',
        bind: { $hero_id: heroId, $itemId: String(itemId) },
      });

      useHeroItem(
        database,
        createControllerArgs<'/me/hero/item', 'post'>({
          context: { playerId },
          body: { itemId, amount },
        }),
      );

      // Verify health
      const updatedHero = database.selectValue({
        sql: 'SELECT health FROM heroes WHERE id = $hero_id',
        bind: { $hero_id: heroId },
        schema: z.number(),
      })!;

      expect(updatedHero).toBe(70);

      // Verify inventory
      const inventory = database.selectValue({
        sql: 'SELECT amount FROM hero_inventory WHERE hero_id = $hero_id AND item_id = $itemId',
        bind: { $hero_id: heroId, $itemId: String(itemId) },
        schema: z.number(),
      })!;

      expect(inventory).toBe(10);
    });

    test('should not use more healing potions than needed to reach 100 health', async () => {
      using database = await prepareTestDatabase();

      const heroId = database.selectValue({
        sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.number(),
      })!;

      // Set health to 90
      database.exec({
        sql: 'UPDATE heroes SET health = 90 WHERE id = $hero_id',
        bind: { $hero_id: heroId },
      });

      const itemId = 1021; // HEALING_POTION
      const amount = 20;

      // Seed inventory
      database.exec({
        sql: 'INSERT INTO hero_inventory (hero_id, item_id, amount) VALUES ($hero_id, $itemId, 30)',
        bind: { $hero_id: heroId, $itemId: String(itemId) },
      });

      useHeroItem(
        database,
        createControllerArgs<'/me/hero/item', 'post'>({
          context: { playerId },
          body: { itemId, amount },
        }),
      );

      // Verify health
      const updatedHero = database.selectValue({
        sql: 'SELECT health FROM heroes WHERE id = $hero_id',
        bind: { $hero_id: heroId },
        schema: z.number(),
      })!;

      expect(updatedHero).toBe(100);

      // Verify inventory (only 10 should be used)
      const inventory = database.selectValue({
        sql: 'SELECT amount FROM hero_inventory WHERE hero_id = $hero_id AND item_id = $itemId',
        bind: { $hero_id: heroId, $itemId: String(itemId) },
        schema: z.number(),
      })!;

      expect(inventory).toBe(20);
    });

    test('should use book of wisdom and reset attributes', async () => {
      using database = await prepareTestDatabase();

      const heroId = database.selectValue({
        sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.number(),
      })!;

      // Set attributes to some values
      database.exec({
        sql: `
          UPDATE hero_selectable_attributes
          SET
            attack_power = 10,
            resource_production = 10,
            attack_bonus = 10,
            defence_bonus = 10
          WHERE hero_id = $hero_id
        `,
        bind: { $hero_id: heroId },
      });

      const itemId = 1022; // BOOK_OF_WISDOM
      const amount = 1;

      // Seed inventory
      database.exec({
        sql: 'INSERT INTO hero_inventory (hero_id, item_id, amount) VALUES ($hero_id, $itemId, 1)',
        bind: { $hero_id: heroId, $itemId: String(itemId) },
      });

      useHeroItem(
        database,
        createControllerArgs<'/me/hero/item', 'post'>({
          context: { playerId },
          body: { itemId, amount },
        }),
      );

      // Verify attributes
      const updatedHero = database.selectObject({
        sql: 'SELECT attack_power, resource_production, attack_bonus, defence_bonus FROM hero_selectable_attributes WHERE hero_id = $hero_id',
        bind: { $hero_id: heroId },
        schema: z.strictObject({
          attack_power: z.number(),
          resource_production: z.number(),
          attack_bonus: z.number(),
          defence_bonus: z.number(),
        }),
      })!;

      expect(updatedHero.attack_power).toBe(0);
      expect(updatedHero.resource_production).toBe(0);
      expect(updatedHero.attack_bonus).toBe(0);
      expect(updatedHero.defence_bonus).toBe(0);

      // Verify hero stats reset
      const updatedHeroStats = database.selectObject({
        sql: 'SELECT base_attack_power, attack_bonus, defence_bonus FROM heroes WHERE id = $hero_id',
        bind: { $hero_id: heroId },
        schema: z.strictObject({
          base_attack_power: z.number(),
          attack_bonus: z.number(),
          defence_bonus: z.number(),
        }),
      })!;

      // Gauls get 80 initial strength
      expect(updatedHeroStats.base_attack_power).toBe(80);
      expect(updatedHeroStats.attack_bonus).toBe(0);
      expect(updatedHeroStats.defence_bonus).toBe(0);

      const effects = database.selectObjects({
        sql: `
          SELECT ei.effect, e.value
          FROM effects e
          JOIN effect_ids ei ON e.effect_id = ei.id
          WHERE e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero') AND e.source_specifier = 0
        `,
        schema: z.strictObject({ effect: effectIdSchema, value: z.number() }),
      });

      expect(effects).toContainEqual({ effect: 'woodProduction', value: 0 });
      expect(effects).toContainEqual({ effect: 'clayProduction', value: 0 });
      expect(effects).toContainEqual({ effect: 'ironProduction', value: 0 });
      expect(effects).toContainEqual({ effect: 'wheatProduction', value: 0 });

      // Verify inventory (deleted)
      const inventory = database.selectValue({
        sql: 'SELECT amount FROM hero_inventory WHERE hero_id = $hero_id AND item_id = $itemId',
        bind: { $hero_id: heroId, $itemId: String(itemId) },
        schema: z.number(),
      });

      expect(inventory).toBeUndefined();
    });

    test('should throw error if not enough items in inventory', async () => {
      using database = await prepareTestDatabase();

      const itemId = 1021; // HEALING_POTION
      const amount = 10;

      expect(() => {
        useHeroItem(
          database,
          createControllerArgs<'/me/hero/item', 'post'>({
            context: { playerId },
            body: { itemId, amount },
          }),
        );
      }).toThrow('Not enough items in inventory');
    });
  });

  describe(changeHeroResourceToProduce, () => {
    test('should update resource to produce', async () => {
      using database = await prepareTestDatabase();

      const result = changeHeroResourceToProduce(
        database,
        createControllerArgs<'/me/hero/resource-to-produce', 'patch'>({
          context: { playerId },
          body: { resource: 'wood' },
        }),
      );

      const village = database.selectObject({
        sql: `
          SELECT v.tile_id AS tileId, v.slug AS villageSlug
          FROM heroes h
          JOIN villages v ON v.id = h.village_id
          WHERE h.player_id = $player_id
        `,
        bind: { $player_id: playerId },
        schema: z.strictObject({
          tileId: villageSchema.shape.tileId,
          villageSlug: villageSchema.shape.slug,
        }),
      })!;

      expect(result).toStrictEqual(village);

      const hero = database.selectValue({
        sql: 'SELECT resource_to_produce FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.string(),
      })!;

      expect(hero).toBe('wood');

      const effects = database.selectObjects({
        sql: `
          SELECT ei.effect, e.value
          FROM effects e
          JOIN effect_ids ei ON e.effect_id = ei.id
          WHERE e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero') AND e.source_specifier = 0
        `,
        schema: z.strictObject({ effect: effectIdSchema, value: z.number() }),
      });

      // Default resourceProduction is 4. Others focused is 30.
      // 30 * 4 = 120.
      // woodProduction should be 120. Others should be 0.
      expect(effects).toContainEqual({ effect: 'woodProduction', value: 120 });
      expect(effects).toContainEqual({ effect: 'clayProduction', value: 0 });
      expect(effects).toContainEqual({ effect: 'ironProduction', value: 0 });
      expect(effects).toContainEqual({ effect: 'wheatProduction', value: 0 });
    });

    test('should update resource production effects for Egyptians when resource to produce is changed', async () => {
      using database = await prepareTestDatabase();

      // Change tribe to Egyptians
      database.exec({
        sql: "UPDATE players SET tribe_id = (SELECT id FROM tribe_ids WHERE tribe = 'egyptians') WHERE id = $player_id",
        bind: { $player_id: playerId },
      });

      // Update selectable attributes to have some resource production
      database.exec({
        sql: 'UPDATE hero_selectable_attributes SET resource_production = 10 WHERE hero_id = (SELECT id FROM heroes WHERE player_id = $player_id)',
        bind: { $player_id: playerId },
      });

      changeHeroResourceToProduce(
        database,
        createControllerArgs<'/me/hero/resource-to-produce', 'patch'>({
          context: { playerId },
          body: { resource: 'clay' },
        }),
      );

      const effects = database.selectObjects({
        sql: `
          SELECT ei.effect, e.value
          FROM effects e
          JOIN effect_ids ei ON e.effect_id = ei.id
          WHERE e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero') AND e.source_specifier = 0
        `,
        schema: z.strictObject({ effect: effectIdSchema, value: z.number() }),
      });

      // Egyptians have focused production per point = 40. Points is 10.
      // 40 * 10 = 400.
      expect(effects).toContainEqual({ effect: 'clayProduction', value: 400 });
      expect(effects).toContainEqual({ effect: 'woodProduction', value: 0 });
      expect(effects).toContainEqual({ effect: 'ironProduction', value: 0 });
      expect(effects).toContainEqual({ effect: 'wheatProduction', value: 0 });
    });

    test('should update resource production effects to shared when resource to produce is changed to shared', async () => {
      using database = await prepareTestDatabase();

      // First set it to something else
      database.exec({
        sql: "UPDATE heroes SET resource_to_produce = 'iron' WHERE player_id = $player_id",
        bind: { $player_id: playerId },
      });

      changeHeroResourceToProduce(
        database,
        createControllerArgs<'/me/hero/resource-to-produce', 'patch'>({
          context: { playerId },
          body: { resource: 'shared' },
        }),
      );

      const effects = database.selectObjects({
        sql: `
          SELECT ei.effect, e.value
          FROM effects e
          JOIN effect_ids ei ON e.effect_id = ei.id
          WHERE e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero') AND e.source_specifier = 0
        `,
        schema: z.strictObject({ effect: effectIdSchema, value: z.number() }),
      });

      // Default resourceProduction is 4. Others shared is 9.
      // 9 * 4 = 36.
      expect(effects).toContainEqual({ effect: 'woodProduction', value: 36 });
      expect(effects).toContainEqual({ effect: 'clayProduction', value: 36 });
      expect(effects).toContainEqual({ effect: 'ironProduction', value: 36 });
      expect(effects).toContainEqual({ effect: 'wheatProduction', value: 36 });
    });
  });
});
