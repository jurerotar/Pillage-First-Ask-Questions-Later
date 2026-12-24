import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  getTestVillage,
  prepareTestDatabase,
  setTestBuildingLevel,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { getAdventureDuration } from '@pillage-first/game-assets/utils/adventures';
import { createTroopMovementAdventureEventMock } from '@pillage-first/mocks/event';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import {
  reportOutcomeSchema,
  reportTypeSchema,
} from '@pillage-first/types/models/report';
import {
  getCreationRules,
  insertEventsWithSideEffects,
} from '../../../../utils/__tests__/event-resolver-helpers';
import { calculateAdventureDuration } from '../../../../utils/adventures';
import { createEvents } from '../../../../utils/create-event';
import { getVillageTileId } from '../../../../utils/village';
import {
  baseEventRowSchema,
  mapEventRowToTypedEvent,
} from '../../../../utils/zod/event-schemas';
import { adventureMovementResolver } from '../troop-movement-adventure-resolver';
import { getTileIdByCoordinates } from './troop-movement-helpers';

describe('creation validation', () => {
  test('the hero cannot start an adventure without a Rally Point', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId, tileId } = getTestVillage(database);
    setTestBuildingLevel(database, villageId, 'RALLY_POINT', 0, 39);

    expect(() =>
      createEvents<'troopMovementAdventure'>(database, {
        type: 'troopMovementAdventure',
        villageId,
        originTileId: tileId,
        targetTileId: tileId,
        troops: { HERO: 1 },
      }),
    ).toThrow('A Rally Point is needed to send troops');
  });

  test('troopMovementAdventure - rejects the movement if no adventure points are available', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId, tileId: targetTileId } = getTestVillage(database);

    database.exec({
      sql: `
        UPDATE hero_adventures
        SET available = 0
        WHERE hero_id = (
          SELECT id
          FROM heroes
          WHERE player_id = $player_id
        )
      `,
      bind: { $player_id: PLAYER_ID },
    });

    expect(
      getCreationRules(
        database,
        createTroopMovementAdventureEventMock({ villageId, targetTileId }),
      ).validate(Date.now()),
    ).toContain('No adventure points available');
  });

  test('troopMovementAdventure - accepts the movement if adventure points are available', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId, tileId: targetTileId } = getTestVillage(database);

    database.exec({
      sql: `
        UPDATE hero_adventures
        SET available = 1
        WHERE hero_id = (
          SELECT id
          FROM heroes
          WHERE player_id = $player_id
        )
      `,
      bind: { $player_id: PLAYER_ID },
    });

    expect(
      getCreationRules(
        database,
        createTroopMovementAdventureEventMock({
          villageId,
          originTileId: targetTileId,
          targetTileId,
        }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('troopMovementAdventure - rejects the movement if hero is reinforcing another village', async () => {
    using database = await prepareTestDatabase();

    const homeVillage = getTestVillage(database);
    const reinforcedVillage = createTestVillage(
      database,
      'Reinforced Adventure Validation Village',
    );

    database.exec({
      sql: `
        UPDATE hero_adventures
        SET available = 1
        WHERE hero_id = (
          SELECT id
          FROM heroes
          WHERE player_id = $player_id
        )
      `,
      bind: { $player_id: PLAYER_ID },
    });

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
        $player_id: PLAYER_ID,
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
        $tile_id: reinforcedVillage.tileId,
        $source_tile_id: homeVillage.tileId,
      },
    });

    expect(
      getCreationRules(
        database,
        createTroopMovementAdventureEventMock({
          villageId: homeVillage.id,
          targetTileId: homeVillage.tileId,
        }),
      ).validate(Date.now()),
    ).toContain('Hero is not stationed in his home village');
  });
});

describe('insert side effects', () => {
  test('troopMovementAdventure - should materialize accrued points before spending one', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
    const heroId = database.selectValue({
      sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
      bind: { $player_id: PLAYER_ID },
      schema: z.number(),
    })!;

    vi.useFakeTimers();
    vi.setSystemTime(new Date(9 * 60 * 60 * 1000));

    database.exec({
      sql: 'UPDATE servers SET created_at = 0',
    });

    database.exec({
      sql: `
        UPDATE hero_adventures
        SET available = 3, last_updated_at = 0
        WHERE hero_id = $hero_id
      `,
      bind: { $hero_id: heroId },
    });

    insertEventsWithSideEffects(database, [
      createTroopMovementAdventureEventMock({ villageId }),
    ]);

    const adventures = database.selectObject({
      sql: `
        SELECT available, last_updated_at AS lastUpdatedAt
        FROM hero_adventures
        WHERE hero_id = $hero_id
      `,
      bind: { $hero_id: heroId },
      schema: z.strictObject({
        available: z.number(),
        lastUpdatedAt: z.number(),
      }),
    })!;

    expect(adventures.available).toBe(3);

    expect(adventures.lastUpdatedAt).toBe(9 * 60 * 60 * 1000);

    vi.useRealTimers();
  });
});

const mockRandom = (rolls: number[]) => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0);

  for (const roll of rolls) {
    random.mockReturnValueOnce(roll);
  }

  return random;
};

describe('adventure movement', () => {
  test('outbound and return trips match the preview at triple speed', async () => {
    using database = await prepareTestDatabase();

    database.execMulti({
      sql: `
        UPDATE servers SET seed = 'adventure', speed = 3;
        UPDATE hero_adventures SET completed = 4;
      `,
    });

    const duration = getAdventureDuration('adventure', 4, 3);

    expect(calculateAdventureDuration(database, false)).toBe(duration);

    database.exec({ sql: 'UPDATE hero_adventures SET completed = 5' });

    expect(calculateAdventureDuration(database, true)).toBe(duration);
  });

  test('should handle hero surviving adventure', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;

    const heroId = database.selectValue({
      sql: 'SELECT id FROM heroes WHERE player_id = (SELECT player_id FROM villages WHERE id = $village_id);',
      bind: { $village_id: villageId },
      schema: z.number(),
    })!;

    // Setup hero state
    database.exec({
      sql: 'UPDATE heroes SET health = 100, damage_reduction = 2, experience = 0 WHERE id = $hero_id;',
      bind: { $hero_id: heroId },
    });

    database.exec({
      sql: 'UPDATE hero_adventures SET completed = 5 WHERE hero_id = $hero_id;',
      bind: { $hero_id: heroId },
    });

    const mockEvent = createTroopMovementAdventureEventMock({
      id: 1,
      startsAt: 1000,
      duration: 500,
      villageId,
      originTileId: getVillageTileId(database, villageId),
      targetTileId: getTileIdByCoordinates(database, { x: 1, y: 1 }),
      troops: { HERO: 1 },
    });

    using _random = mockRandom([0.1, 0.7, 0.75]);

    adventureMovementResolver.resolve(database, mockEvent, createEvents);

    const hero = database.selectObject({
      sql: 'SELECT health, experience FROM heroes WHERE id = $hero_id;',
      bind: { $hero_id: heroId },
      schema: z.strictObject({ health: z.number(), experience: z.number() }),
    })!;

    const adventures = database.selectValue({
      sql: 'SELECT completed FROM hero_adventures WHERE hero_id = $hero_id;',
      bind: { $hero_id: heroId },
      schema: z.number(),
    })!;

    // Damage = 5 - 2 = 3. Health 100 -> 97.
    // Experience = (5 + 1) * 10 = 60.
    // Completed = 5 -> 6.
    expect(hero.health).toBe(97);

    expect(hero.experience).toBe(60);

    expect(adventures).toBe(6);

    const report = database.selectObject({
      sql: `
        SELECT
          r.village_id,
          r.timestamp,
          rti.report_type,
          roi.report_outcome,
          har.adventure_id,
          har.item_id,
          har.item_amount,
          har.health_before,
          har.health_after
        FROM
          reports r
          JOIN report_type_ids rti ON r.type_id = rti.id
          JOIN report_outcome_ids roi ON r.report_outcome_id = roi.id
          JOIN hero_adventure_reports har ON r.id = har.report_id
        WHERE r.timestamp = $timestamp;
      `,
      bind: { $timestamp: mockEvent.resolvesAt },
      schema: z.strictObject({
        village_id: z.number(),
        timestamp: z.number(),
        report_type: reportTypeSchema,
        report_outcome: reportOutcomeSchema,
        adventure_id: z.number(),
        item_id: z.number().nullable(),
        item_amount: z.number().nullable(),
        health_before: z.number(),
        health_after: z.number(),
      }),
    })!;

    expect(report).toStrictEqual({
      village_id: villageId,
      timestamp: mockEvent.resolvesAt,
      report_type: 'adventure',
      report_outcome: 'heroAdventure',
      adventure_id: 6,
      item_id: 1030,
      item_amount: 9,
      health_before: 100,
      health_after: 97,
    });

    const inventoryAmount = database.selectValue({
      sql: 'SELECT amount FROM hero_inventory WHERE hero_id = $hero_id AND item_id = $item_id;',
      bind: { $hero_id: heroId, $item_id: report.item_id },
      schema: z.number(),
    });

    expect(inventoryAmount).toBe(report.item_amount);

    // Check if return event was created
    const returnEventRow = database.selectObject({
      sql: "SELECT id, type, starts_at, duration, resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn';",
      schema: baseEventRowSchema,
    })!;

    const returnEvent = mapEventRowToTypedEvent(
      returnEventRow,
    ) as GameEvent<'troopMovementReturn'>;

    expect(returnEvent).toBeDefined();

    expect(returnEvent.startsAt).toBe(mockEvent.resolvesAt);

    expect(returnEvent.targetTileId).toBe(
      getVillageTileId(database, villageId),
    );

    // Verify quest completion
    const quest = database.selectValue({
      sql: "SELECT completed_at FROM quests WHERE quest_id = 'adventureCount-1';",
      schema: z.number().nullable(),
    });

    expect(quest).toBe(1500);

    const nextRegenerationAt = database.selectValue({
      sql: 'SELECT next_health_regeneration_at FROM heroes WHERE id = $hero_id;',
      bind: { $hero_id: heroId },
      schema: z.number().nullable(),
    });

    expect(nextRegenerationAt).toBe(mockEvent.resolvesAt + 8_640_000);
  });

  test('applies healing due at the adventure deadline before damage', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const heroId = database.selectValue({
      sql: 'SELECT id FROM heroes WHERE player_id = (SELECT player_id FROM villages WHERE id = $village_id);',
      bind: { $village_id: villageId },
      schema: z.number(),
    })!;

    database.exec({
      sql: 'UPDATE heroes SET health = 5, damage_reduction = 0, next_health_regeneration_at = 1500 WHERE id = $hero_id;',
      bind: { $hero_id: heroId },
    });

    const originTileId = getVillageTileId(database, villageId);
    const adventure = createTroopMovementAdventureEventMock({
      startsAt: 1000,
      duration: 500,
      villageId,
      originTileId,
      targetTileId: getTileIdByCoordinates(database, { x: 1, y: 1 }),
      troops: { HERO: 1 },
    });

    adventureMovementResolver.resolve(database, adventure, createEvents);

    expect(
      database.selectObject({
        sql: 'SELECT health, next_health_regeneration_at FROM heroes WHERE id = $hero_id;',
        bind: { $hero_id: heroId },
        schema: z.strictObject({
          health: z.number(),
          next_health_regeneration_at: z.number(),
        }),
      }),
    ).toEqual({ health: 1, next_health_regeneration_at: 8_641_500 });
  });

  test('should handle hero death during adventure', async () => {
    using database = await prepareTestDatabase();

    const villageId = 1;
    const heroId = database.selectValue({
      sql: 'SELECT id FROM heroes WHERE player_id = (SELECT player_id FROM villages WHERE id = $village_id);',
      bind: { $village_id: villageId },
      schema: z.number(),
    })!;

    // Setup hero state - very low health, no damage reduction
    database.exec({
      sql: 'UPDATE heroes SET health = 3, damage_reduction = 0, experience = 100 WHERE id = $hero_id;',
      bind: { $hero_id: heroId },
    });

    database.exec({
      sql: 'UPDATE hero_adventures SET completed = 5 WHERE hero_id = $hero_id;',
      bind: { $hero_id: heroId },
    });

    const mockEvent = createTroopMovementAdventureEventMock({
      id: 1,
      startsAt: 1000,
      duration: 500,
      villageId,
      originTileId: getVillageTileId(database, villageId),
      targetTileId: getTileIdByCoordinates(database, { x: 1, y: 1 }),
      troops: { HERO: 1 },
    });

    adventureMovementResolver.resolve(database, mockEvent, createEvents);

    const hero = database.selectObject({
      sql: 'SELECT health, experience FROM heroes WHERE id = $hero_id;',
      bind: { $hero_id: heroId },
      schema: z.strictObject({ health: z.number(), experience: z.number() }),
    })!;

    const adventures = database.selectValue({
      sql: 'SELECT completed FROM hero_adventures WHERE hero_id = $hero_id;',
      bind: { $hero_id: heroId },
      schema: z.number(),
    })!;

    // Damage = 5. Health 3 -> 0.
    // No experience gain.
    // Completed stays same.
    expect(hero.health).toBe(0);

    expect(hero.experience).toBe(100);

    expect(adventures).toBe(5);

    const report = database.selectObject({
      sql: `
        SELECT
          har.adventure_id,
          har.item_id,
          har.item_amount,
          har.health_before,
          har.health_after
        FROM
          hero_adventure_reports har
          JOIN reports r ON har.report_id = r.id
        WHERE r.village_id = $village_id AND har.health_before = 3;
      `,
      bind: { $village_id: villageId },
      schema: z.strictObject({
        adventure_id: z.number(),
        item_id: z.number().nullable(),
        item_amount: z.number().nullable(),
        health_before: z.number(),
        health_after: z.number(),
      }),
    });

    expect(report).toStrictEqual({
      adventure_id: 6,
      item_id: null,
      item_amount: null,
      health_before: 3,
      health_after: 0,
    });

    const inventoryCount = database.selectValue({
      sql: 'SELECT COUNT(*) FROM hero_inventory WHERE hero_id = $hero_id;',
      bind: { $hero_id: heroId },
      schema: z.number(),
    });

    expect(inventoryCount).toBe(0);

    // Check if return event was NOT created
    const returnEventRow = database.selectObject({
      sql: "SELECT id, type, starts_at, duration, resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn';",
      schema: baseEventRowSchema,
    });

    const returnEvent = returnEventRow
      ? (mapEventRowToTypedEvent(
          returnEventRow,
        ) as GameEvent<'troopMovementReturn'>)
      : undefined;

    expect(returnEvent).toBeUndefined();

    const nextRegenerationAt = database.selectValue({
      sql: 'SELECT next_health_regeneration_at FROM heroes WHERE id = $hero_id;',
      bind: { $hero_id: heroId },
      schema: z.number().nullable(),
    });

    expect(nextRegenerationAt).toBeNull();

    // Check if hero effects were removed
    const effectsCount = database.selectValue({
      sql: "SELECT COUNT(*) FROM effects WHERE tile_id = (SELECT v.tile_id FROM heroes h JOIN villages v ON v.id = h.village_id WHERE h.id = $hero_id) AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero');",
      bind: { $hero_id: heroId },
      schema: z.number(),
    });

    expect(effectsCount).toBe(0);
  });
});
