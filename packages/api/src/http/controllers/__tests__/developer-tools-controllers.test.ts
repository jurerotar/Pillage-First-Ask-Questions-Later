import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  prepareTestDatabase,
  setTestServerConfiguration,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { getVillageSize } from '@pillage-first/game-assets/utils/get-village-size';
import { calculateTotalUnitWheatConsumption } from '@pillage-first/game-assets/utils/troops';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import {
  createAnimalCageProductionEventMock,
  createBuildingConstructionEventMock,
  createBuildingDestructionEventMock,
  createBuildingLevelChangeEventMock,
  createGatherersHutGatheringTripEventMock,
  createHuntersLodgeHuntEventMock,
  createTrapperCageProductionEventMock,
  createTroopMovementAdventureEventMock,
  createTroopTrainingEventMock,
  createUnitImprovementEventMock,
  createUnitResearchEventMock,
} from '@pillage-first/mocks/event';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import {
  getTroopAmount,
  troopEntries,
} from '@pillage-first/types/models/troop';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import { getDeveloperSettings } from '../../../cache/developer-settings-cache';
import { getServer } from '../../../cache/server-cache';
import { createEvents } from '../../../utils/create-event';
import { calculatePlayerCulturePointsProduction } from '../../../utils/culture-points';
import { insertEvents } from '../../../utils/insert-events';
import { getLoyalty } from '../../../utils/loyalty';
import {
  baseEventRowSchema,
  mapEventRowToTypedEvent,
} from '../../../utils/zod/event-schemas';
import { raidMovementResolver } from '../../events/resolvers/troop-movement-raid-resolver';
import { scoutingMovementResolver } from '../../events/resolvers/troop-movement-scouting-resolver';
import {
  cancelScheduling,
  resetSchedulerForTesting,
  scheduleNextEvent,
} from '../../events/scheduler/scheduler';
import { createSchedulerDataSource } from '../../events/scheduler/scheduler-data-source';
import {
  adjustCulturePoints,
  adjustVillageLoyalty,
  getNpcRaidOptions,
  incrementHeroAdventurePoints,
  launchNpcRaid,
  levelUpHero,
  respawnNpcTroops,
  spawnHeroItem,
  updateDeveloperSettings,
} from '../developer-tools-controllers';
import { startHeroAdventure } from '../hero-controllers';
import { createControllerArgs } from './utils/controller-args';

describe('developer-tools-controllers', () => {
  const playerId = PLAYER_ID;

  test('NPC scouting counts and sends only idle scouts', async () => {
    using database = await prepareTestDatabase();

    const targetTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE player_id = $player LIMIT 1',
      bind: { $player: playerId },
      schema: tileIdSchema,
    })!;

    const options = getNpcRaidOptions(
      database,
      createControllerArgs<'/developer/npc/raid-options'>({
        query: { mode: 'scout' },
      }),
    );

    expect(options.map(({ size }) => size)).not.toContain('xxs');

    const { size, min, max } = options.find((option) => option.size === 'md')!;
    const { amount } = launchNpcRaid(
      database,
      createControllerArgs<'/developer/npc/raid', 'post'>({
        body: { mode: 'scout', size, targetTileId },
      }),
    );

    const event = mapEventRowToTypedEvent(
      database.selectObject({
        sql: "SELECT * FROM events WHERE type = 'troopMovementScouting'",
        schema: baseEventRowSchema,
      })!,
    );

    if (event.type !== 'troopMovementScouting') {
      throw new Error('Expected an incoming scouting mission');
    }

    expect(event.targetTileId).toBe(targetTileId);
    expect(event.scoutingTarget).toBe('resources');
    expect(getTroopAmount(event.troops)).toBe(amount);
    expect(amount).toBeGreaterThanOrEqual(min);
    expect(amount).toBeLessThanOrEqual(max);

    for (const [unit] of troopEntries(event.troops)) {
      expect(getUnitDefinition(unit).tier).toBe('scout');
    }

    const remaining = database.selectValues({
      sql: `
        SELECT u.unit
        FROM troops t
        JOIN unit_ids u ON u.id = t.unit_id
        WHERE t.tile_id = $tile AND t.source_tile_id = $tile
      `,
      bind: { $tile: event.originTileId },
      schema: unitIdSchema,
    });

    expect(remaining.length).toBeGreaterThan(0);
    expect(
      remaining.some((unit) => getUnitDefinition(unit).tier === 'scout'),
    ).toBe(false);

    scoutingMovementResolver.resolve(database, event, createEvents);
  });

  test('an NPC raid sends the selected size’s stationed troops to the player village', async () => {
    using database = await prepareTestDatabase();

    const targetTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE player_id = $player LIMIT 1',
      bind: { $player: playerId },
      schema: tileIdSchema,
    })!;

    const options = getNpcRaidOptions(
      database,
      createControllerArgs<'/developer/npc/raid-options'>({
        query: { mode: 'raid' },
      }),
    );

    expect(options).toHaveLength(9);

    const { size, min, max } = options.find((option) => option.size === 'md')!;
    const { amount, x, y } = launchNpcRaid(
      database,
      createControllerArgs<'/developer/npc/raid', 'post'>({
        body: { mode: 'raid', size, targetTileId },
      }),
    );

    expect(
      getVillageSize(getServer(database).configuration.mapSize, x, y),
    ).toBe(size);
    expect(amount).toBeGreaterThanOrEqual(min);
    expect(amount).toBeLessThanOrEqual(max);

    const raid = mapEventRowToTypedEvent(
      database.selectObject({
        sql: "SELECT * FROM events WHERE type = 'troopMovementRaid'",
        schema: baseEventRowSchema,
      })!,
    );

    if (raid.type !== 'troopMovementRaid') {
      throw new Error('Expected an incoming raid');
    }

    expect(raid.targetTileId).toBe(targetTileId);
    expect(getTroopAmount(raid.troops)).toBe(amount);
    expect(
      database.selectValue({
        sql: 'SELECT COUNT(*) FROM troops WHERE tile_id = $tile AND source_tile_id = $tile',
        bind: { $tile: raid.originTileId },
        schema: z.number(),
      }),
    ).toBe(0);

    expect(
      respawnNpcTroops(
        database,
        createControllerArgs<'/developer/npc/respawn-troops', 'post'>({}),
      ),
    ).toEqual({ restored: 0 });

    raidMovementResolver.resolve(database, raid, createEvents);

    expect(
      database.selectValue({
        sql: `SELECT COUNT(*) FROM reports r JOIN villages v ON v.id = r.village_id
            WHERE v.tile_id = $target`,
        bind: { $target: targetTileId },
        schema: z.number(),
      }),
    ).toBeGreaterThan(0);
  });

  test('respawns only empty NPC villages and records upkeep once', async () => {
    using database = await prepareTestDatabase();

    const targets = database.selectValues({
      sql: 'SELECT tile_id FROM villages WHERE player_id <> $player LIMIT 2',
      bind: { $player: playerId },
      schema: tileIdSchema,
    });

    database.exec({
      sql: `
        DELETE FROM troops
        WHERE tile_id IN (SELECT value FROM json_each($targets))
           OR tile_id IN (SELECT tile_id FROM villages WHERE player_id = $player)
      `,
      bind: { $targets: JSON.stringify(targets), $player: playerId },
    });

    const respawn = () =>
      respawnNpcTroops(
        database,
        createControllerArgs<'/developer/npc/respawn-troops', 'post'>({}),
      );

    expect(respawn()).toEqual({ restored: 2 });
    expect(respawn()).toEqual({ restored: 0 });

    for (const tileId of targets) {
      const troops = database.selectObjects({
        sql: `
          SELECT u.unit AS unitId, t.amount
          FROM troops t
          JOIN unit_ids u ON u.id = t.unit_id
          WHERE t.tile_id = $tile AND t.source_tile_id = $tile
        `,
        bind: { $tile: tileId },
        schema: z.object({
          unitId: unitIdSchema,
          amount: z.number().positive(),
        }),
      });

      const upkeep = calculateTotalUnitWheatConsumption(troops);
      expect(upkeep).toBeGreaterThan(0);

      expect(
        database.selectValues({
          sql: `
          SELECT value FROM effects
          WHERE tile_id = $tile
            AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
            AND effect_id = (SELECT id FROM effect_ids WHERE effect = 'wheatProduction')
        `,
          bind: { $tile: tileId },
          schema: z.number(),
        }),
      ).toEqual([upkeep]);
    }
  });

  test('culture-point adjustments settle accrued points and apply each signed amount', async () => {
    using database = await prepareTestDatabase();

    const start = database.selectValue({
      sql: 'SELECT culture_points_updated_at FROM culture_points WHERE player_id = $player_id;',
      bind: { $player_id: playerId },
      schema: z.number(),
    })!;

    const now = start + 86_400_000;
    using _clock = vi.spyOn(Date, 'now').mockReturnValue(now);

    let expected = 500 + calculatePlayerCulturePointsProduction(database);

    for (const amount of [1_000, 10_000, -1_000, -10_000]) {
      adjustCulturePoints(
        database,
        createControllerArgs<'/developer/me/culture-points', 'patch'>({
          body: { amount },
        }),
      );

      expected += amount;

      expect(
        database.selectObject({
          sql: 'SELECT culture_points AS points, culture_points_updated_at AS updatedAt FROM culture_points WHERE player_id = $player_id;',
          bind: { $player_id: playerId },
          schema: z.strictObject({
            points: z.number(),
            updatedAt: z.number(),
          }),
        }),
      ).toStrictEqual({ points: expected, updatedAt: now });
    }
  });

  describe(adjustVillageLoyalty, () => {
    test('settles elapsed loyalty ticks before applying another adjustment', async () => {
      using database = await prepareTestDatabase();

      setTestServerConfiguration(database, { createdAt: 1000, speed: 2 });

      const tileId = database.selectValue({
        sql: 'SELECT tile_id FROM villages WHERE id = 1;',
        schema: villageSchema.shape.tileId,
      })!;

      const firstTick = 1_801_000;
      using clock = vi.spyOn(Date, 'now').mockReturnValue(firstTick - 1);

      const adjust = (amount: number) => {
        adjustVillageLoyalty(
          database,
          createControllerArgs<'/developer/tiles/:tileId/loyalty', 'patch'>({
            path: { tileId },
            body: { amount },
          }),
        );
      };

      adjust(-10);

      expect(getLoyalty(database, tileId)).toMatchObject({
        loyalty: 90,
        nextLoyaltyIncreaseAt: firstTick,
      });

      clock.mockReturnValue(firstTick);
      const { loyaltyIncreaseAmount } = getLoyalty(database, tileId);
      adjust(-10);

      expect(getLoyalty(database, tileId)).toMatchObject({
        loyalty: 80 + loyaltyIncreaseAmount,
        nextLoyaltyIncreaseAt: 3_601_000,
      });

      adjust(100);

      expect(getLoyalty(database, tileId)).toMatchObject({
        loyalty: 100,
        nextLoyaltyIncreaseAt: null,
      });
      expect(
        database.selectValue({
          sql: "SELECT COUNT(*) FROM events WHERE type = 'loyaltyIncrease';",
          schema: z.int(),
        }),
      ).toBe(0);
    });
  });

  describe(updateDeveloperSettings, () => {
    test('should update setting in database', async () => {
      using database = await prepareTestDatabase();

      expect(
        getDeveloperSettings(database).isInstantBuildingConstructionEnabled,
      ).toBe(false);

      updateDeveloperSettings(
        database,
        createControllerArgs<
          '/developer-settings/:developerSettingName',
          'patch'
        >({
          path: {
            developerSettingName: 'isInstantBuildingConstructionEnabled',
          },
          body: { value: true },
        }),
      );

      const settings = database.selectValue({
        sql: 'SELECT is_instant_building_construction_enabled FROM developer_settings',
        schema: z.number(),
      })!;

      expect(settings).toBe(1);
      expect(
        getDeveloperSettings(database).isInstantBuildingConstructionEnabled,
      ).toBe(true);
    });

    test('should instantly finish building events when isInstantBuildingConstructionEnabled is set to true', async () => {
      using database = await prepareTestDatabase();
      const now = Date.now();

      insertEvents(database, [
        createBuildingLevelChangeEventMock({
          startsAt: now + 1000,
          duration: 5000,
          villageId: 1,
        }),
        createBuildingLevelChangeEventMock({
          startsAt: now + 2000,
          duration: 6000,
          villageId: 1,
        }),
        createBuildingConstructionEventMock({
          startsAt: now + 3000,
          duration: 7000,
          villageId: 1,
        }),
        createBuildingDestructionEventMock({
          startsAt: now + 4000,
          duration: 8000,
          villageId: 1,
        }),
        createUnitResearchEventMock({
          startsAt: now + 5000,
          duration: 9000,
          villageId: 1,
        }),
      ]);

      updateDeveloperSettings(
        database,
        createControllerArgs<
          '/developer-settings/:developerSettingName',
          'patch'
        >({
          path: {
            developerSettingName: 'isInstantBuildingConstructionEnabled',
          },
          body: { value: true },
        }),
      );

      const events = database.selectObjects({
        sql: 'SELECT type, duration FROM events ORDER BY type',
        schema: z.strictObject({ type: z.string(), duration: z.number() }),
      });

      expect(
        events.find((e) => e.type === 'buildingLevelChange')?.duration,
      ).toBe(0);
      expect(
        events.find((e) => e.type === 'buildingConstruction')?.duration,
      ).toBe(0);
      expect(
        events.find((e) => e.type === 'buildingDestruction')?.duration,
      ).toBe(0);
      expect(events.find((e) => e.type === 'unitResearch')?.duration).toBe(
        9000,
      );
    });

    test('should instantly finish unit production events when isInstantUnitTrainingEnabled is set to true', async () => {
      using database = await prepareTestDatabase();
      const now = Date.now();

      insertEvents(database, [
        createTroopTrainingEventMock({
          startsAt: now + 1000,
          duration: 5000,
          villageId: 1,
        }),
        createAnimalCageProductionEventMock({
          startsAt: now + 2000,
          duration: 6000,
          villageId: 1,
          amount: 3,
        }),
        createTrapperCageProductionEventMock({
          startsAt: now + 3000,
          duration: 7000,
          villageId: 1,
          amount: 4,
        }),
      ]);

      updateDeveloperSettings(
        database,
        createControllerArgs<
          '/developer-settings/:developerSettingName',
          'patch'
        >({
          path: { developerSettingName: 'isInstantUnitTrainingEnabled' },
          body: { value: true },
        }),
      );

      const events = database.selectObjects({
        sql: `
          SELECT type, duration
          FROM events
          WHERE type IN (
            'troopTraining',
            'animalCageProduction',
            'trapperCageProduction'
          )
        `,
        schema: z.strictObject({ type: z.string(), duration: z.number() }),
      });

      expect(events.find((e) => e.type === 'troopTraining')?.duration).toBe(0);
      expect(
        events.find((e) => e.type === 'animalCageProduction')?.duration,
      ).toBe(0);
      expect(
        events.find((e) => e.type === 'trapperCageProduction')?.duration,
      ).toBe(0);
    });

    test('should instantly finish improvement events when isInstantUnitImprovementEnabled is set to true', async () => {
      using database = await prepareTestDatabase();
      const now = Date.now();

      insertEvents(database, [
        createUnitImprovementEventMock({
          startsAt: now + 1000,
          duration: 5000,
          villageId: 1,
        }),
      ]);

      updateDeveloperSettings(
        database,
        createControllerArgs<
          '/developer-settings/:developerSettingName',
          'patch'
        >({
          path: { developerSettingName: 'isInstantUnitImprovementEnabled' },
          body: { value: true },
        }),
      );

      const events = database.selectValues({
        sql: "SELECT duration FROM events WHERE type = 'unitImprovement'",
        schema: z.number(),
      });

      expect(events[0]).toBe(0);
    });

    test('should instantly finish research events when isInstantUnitResearchEnabled is set to true', async () => {
      using database = await prepareTestDatabase();
      const now = Date.now();

      insertEvents(database, [
        createUnitResearchEventMock({
          startsAt: now + 1000,
          duration: 5000,
          villageId: 1,
        }),
      ]);

      updateDeveloperSettings(
        database,
        createControllerArgs<
          '/developer-settings/:developerSettingName',
          'patch'
        >({
          path: { developerSettingName: 'isInstantUnitResearchEnabled' },
          body: { value: true },
        }),
      );

      const events = database.selectValues({
        sql: "SELECT duration FROM events WHERE type = 'unitResearch'",
        schema: z.number(),
      });

      expect(events[0]).toBe(0);
    });

    test('should instantly finish travel and hunting party events when isInstantUnitTravelEnabled is set to true', async () => {
      using database = await prepareTestDatabase();
      const now = Date.now();

      insertEvents(database, [
        createTroopMovementAdventureEventMock({
          startsAt: now + 1000,
          duration: 5000,
          villageId: 1,
        }),
        createHuntersLodgeHuntEventMock({
          startsAt: now + 2000,
          duration: 6000,
          villageId: 1,
          huntingPartyLevel: 1,
        }),
        createGatherersHutGatheringTripEventMock({
          startsAt: now + 3000,
          duration: 7000,
          villageId: 1,
          troops: {},
        }),
      ]);

      updateDeveloperSettings(
        database,
        createControllerArgs<
          '/developer-settings/:developerSettingName',
          'patch'
        >({
          path: { developerSettingName: 'isInstantUnitTravelEnabled' },
          body: { value: true },
        }),
      );

      const events = database.selectObjects({
        sql: `
          SELECT type, duration
          FROM events
          WHERE type IN ('troopMovementAdventure', 'huntersLodgeHunt', 'gatherersHutGatheringTrip')
        `,
        schema: z.strictObject({ type: z.string(), duration: z.number() }),
      });

      expect(
        events.find((e) => e.type === 'troopMovementAdventure')?.duration,
      ).toBe(0);
      expect(events.find((e) => e.type === 'huntersLodgeHunt')?.duration).toBe(
        0,
      );
      expect(
        events.find((e) => e.type === 'gatherersHutGatheringTrip')?.duration,
      ).toBe(0);
    });

    test('should instantly resolve adventure returns created after enabling instant unit travel', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(1_000_000);
      resetSchedulerForTesting();

      try {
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

        updateDeveloperSettings(
          database,
          createControllerArgs<
            '/developer-settings/:developerSettingName',
            'patch'
          >({
            path: { developerSettingName: 'isInstantUnitTravelEnabled' },
            body: { value: true },
          }),
        );

        scheduleNextEvent(createSchedulerDataSource(database));

        const pendingMovements = database.selectObjects({
          sql: `
            SELECT type, starts_at AS startsAt, duration, resolves_at AS resolvesAt
            FROM events
            WHERE type IN (
              'troopMovementReinforcements',
              'troopMovementRelocation',
              'troopMovementReturn',
              'troopMovementFindNewVillage',
              'troopMovementAttack',
              'troopMovementRaid',
              'troopMovementOasisOccupation',
              'troopMovementAdventure'
            );
          `,
          schema: z.strictObject({
            type: z.string(),
            startsAt: z.number(),
            duration: z.number(),
            resolvesAt: z.number(),
          }),
        });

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

        expect(pendingMovements).toStrictEqual([]);
        expect(heroTroops).toStrictEqual([
          {
            amount: 1,
            tileId: homeVillage.tileId,
            sourceTileId: homeVillage.tileId,
          },
        ]);
      } finally {
        cancelScheduling();
        vi.useRealTimers();
      }
    });
  });

  describe(spawnHeroItem, () => {
    test('should add item to hero inventory', async () => {
      using database = await prepareTestDatabase();

      const heroId = database.selectValue({
        sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.number(),
      })!;

      spawnHeroItem(
        database,
        createControllerArgs<'/developer/heroes/:heroId/spawn-item', 'patch'>({
          path: { heroId },
          body: { itemId: 1, amount: 1 },
        }),
      );

      const inventory = database.selectObjects({
        sql: 'SELECT item_id, amount FROM hero_inventory WHERE hero_id = $hero_id',
        bind: { $hero_id: heroId },
        schema: z.strictObject({ item_id: z.number(), amount: z.number() }),
      });

      expect(inventory).toContainEqual({ item_id: 1, amount: 1 });

      // Spawn again
      spawnHeroItem(
        database,
        createControllerArgs<'/developer/heroes/:heroId/spawn-item', 'patch'>({
          path: { heroId },
          body: { itemId: 1, amount: 1 },
        }),
      );

      const inventoryUpdated = database.selectObjects({
        sql: 'SELECT item_id, amount FROM hero_inventory WHERE hero_id = $hero_id',
        bind: { $hero_id: heroId },
        schema: z.strictObject({ item_id: z.number(), amount: z.number() }),
      });

      expect(inventoryUpdated).toContainEqual({
        item_id: 1,
        amount: 2,
      });
    });
  });

  describe(incrementHeroAdventurePoints, () => {
    test('should increment hero adventure points', async () => {
      using database = await prepareTestDatabase();
      const now = 9 * 60 * 60 * 1000;

      vi.useFakeTimers();
      vi.setSystemTime(new Date(now));

      const heroId = database.selectValue({
        sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.number(),
      })!;

      setTestServerConfiguration(database, { createdAt: 0 });

      database.exec({
        sql: `
          UPDATE hero_adventures
          SET last_updated_at = 0
          WHERE hero_id = $hero_id
        `,
        bind: { $hero_id: heroId },
      });

      incrementHeroAdventurePoints(
        database,
        createControllerArgs<
          '/developer/heroes/:heroId/increment-adventure-points',
          'patch'
        >({
          path: { heroId },
        }),
      );

      const points = database.selectObject({
        sql: 'SELECT available, last_updated_at AS lastUpdatedAt FROM hero_adventures WHERE hero_id = $hero_id',
        bind: { $hero_id: heroId },
        schema: z.strictObject({
          available: z.number(),
          lastUpdatedAt: z.number(),
        }),
      })!;

      expect(points.available).toBe(5);
      expect(points.lastUpdatedAt).toBe(now);

      vi.useRealTimers();
    });
  });

  describe(levelUpHero, () => {
    test('should level up hero by increasing experience to next level', async () => {
      using database = await prepareTestDatabase();

      const hero = database.selectObject({
        sql: 'SELECT id, experience FROM heroes WHERE player_id = $player_id',
        bind: { $player_id: playerId },
        schema: z.strictObject({ id: z.number(), experience: z.number() }),
      })!;

      const heroId = hero.id;

      levelUpHero(
        database,
        createControllerArgs<'/developer/heroes/:heroId/level-up', 'patch'>({
          path: { heroId },
        }),
      );

      const updatedHero = database.selectValue({
        sql: 'SELECT experience FROM heroes WHERE id = $hero_id',
        bind: { $hero_id: heroId },
        schema: z.number(),
      })!;

      // exp for level 0 is 0. nextLevelExp for level 0 is (0+1)*(0+2)*25 = 50
      expect(updatedHero).toBe(50);

      // Level up again
      levelUpHero(
        database,
        createControllerArgs<'/developer/heroes/:heroId/level-up', 'patch'>({
          path: { heroId },
        }),
      );

      const updatedHeroAgain = database.selectValue({
        sql: 'SELECT experience FROM heroes WHERE id = $hero_id',
        bind: { $hero_id: heroId },
        schema: z.number(),
      })!;

      // exp for level 1 is 50. nextLevelExp for level 1 is (1+1)*(1+2)*25 = 150
      expect(updatedHeroAgain).toBe(150);
    });
  });
});
