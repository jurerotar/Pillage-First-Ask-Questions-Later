import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import { prepareTestDatabase } from '@pillage-first/api/testing';
import {
  createGameEventMock,
  createTroopMovementAdventureEventMock,
  createTroopMovementAttackEventMock,
  createTroopMovementFindNewVillageEventMock,
  createTroopMovementRaidEventMock,
  createTroopMovementReinforcementsEventMock,
  createTroopMovementRelocationEventMock,
} from '@pillage-first/mocks/event';
import { effectSchema } from '@pillage-first/types/models/effect';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { questIdSchema } from '@pillage-first/types/models/quest';
import {
  reportOutcomeSchema,
  reportTypeSchema,
} from '@pillage-first/types/models/report';
import { resourcesSchema } from '@pillage-first/types/models/resource';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  insertEffectQuery,
  selectWheatProductionEffectIdQuery,
} from '../../../../queries/effect-queries';
import { createEvents } from '../../../../utils/create-event';
import { calculateResourceSiteResourcesAt } from '../../../../utils/resource-site';
import { removeTroops } from '../../../../utils/troops';
import {
  baseEventRowSchema,
  mapEventRowToTypedEvent,
} from '../../../../utils/zod/event-schemas';
import { createControllerArgs } from '../../../controllers/__tests__/utils/controller-args';
import { getReport } from '../../../controllers/report-controllers';
import { adventureMovementResolver } from '../troop-movement-adventure-resolver';
import { attackMovementResolver } from '../troop-movement-attack-resolver';
import { findNewVillageMovementResolver } from '../troop-movement-find-new-village-resolver';
import { oasisOccupationMovementResolver } from '../troop-movement-oasis-occupation-resolver';
import { raidMovementResolver } from '../troop-movement-raid-resolver';
import { reinforcementMovementResolver } from '../troop-movement-reinforcements-resolver';
import { relocationMovementResolver } from '../troop-movement-relocation-resolver';
import { returnMovementResolver } from '../troop-movement-return-resolver';

const mockRandom = (rolls: number[]) => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0);

  for (const roll of rolls) {
    random.mockReturnValueOnce(roll);
  }

  return random;
};

const getTroopWheatProductionEffectValue = (
  database: DbFacade,
  villageId: number,
) =>
  database.selectValue({
    sql: `
      SELECT e.value
      FROM effects e
        JOIN effect_ids ei ON e.effect_id = ei.id
      WHERE
        e.tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
        AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
        AND ei.effect = 'wheatProduction';
    `,
    bind: { $village_id: villageId },
    schema: z.number(),
  })!;

const setTroopWheatProductionEffectValue = (
  database: DbFacade,
  villageId: number,
  value: number,
) => {
  const wheatEffectId = database.selectValue({
    sql: selectWheatProductionEffectIdQuery,
    schema: z.number(),
  })!;

  database.exec({
    sql: `
      UPDATE effects
      SET value = $value
      WHERE
        tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
        AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
        AND effect_id = $effect_id;
    `,
    bind: {
      $effect_id: wheatEffectId,
      $village_id: villageId,
      $value: value,
    },
  });
};

const getTileIdByCoordinates = (
  database: DbFacade,
  coordinates: { x: number; y: number },
) =>
  database.selectValue({
    sql: 'SELECT id FROM tiles WHERE x = $x AND y = $y;',
    bind: { $x: coordinates.x, $y: coordinates.y },
    schema: tileIdSchema,
  })!;

const getVillageTileId = (database: DbFacade, villageId: number) =>
  database.selectValue({
    sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
    bind: { $village_id: villageId },
    schema: villageSchema.shape.tileId,
  })!;

describe('oasis occupation movement', () => {
  test('should occupy oasis and send troops back', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const originTileId = getVillageTileId(database, villageId);
    const targetTileId = database.selectValue({
      sql: 'SELECT tile_id FROM oasis WHERE village_id IS NULL LIMIT 1;',
      schema: z.number(),
    })!;

    const resolvesAt = Date.now();

    oasisOccupationMovementResolver.resolve(
      database,
      createGameEventMock('troopMovementOasisOccupation', {
        villageId,
        originTileId,
        targetTileId,
        startsAt: resolvesAt - 1000,
        duration: 1000,
        resolvesAt,
        troops: [
          {
            unitId: 'HERO',
            amount: 1,
            tileId: originTileId,
            sourceTileId: originTileId,
          },
        ],
      }),
      createEvents,
    );

    const occupyingVillageId = database.selectValue({
      sql: 'SELECT village_id FROM oasis WHERE tile_id = $tile_id;',
      bind: { $tile_id: targetTileId },
      schema: z.number().nullable(),
    });

    const returnEvent = database.selectObject({
      sql: `
        SELECT
          JSON_EXTRACT(meta, '$.originTileId') AS origin_tile_id,
          JSON_EXTRACT(meta, '$.targetTileId') AS target_tile_id,
          JSON_EXTRACT(meta, '$.originalMovementType') AS original_movement_type
        FROM
          events
        WHERE
          type = 'troopMovementReturn'
        LIMIT 1;
      `,
      schema: z.strictObject({
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
        original_movement_type: z.string(),
      }),
    })!;

    expect(occupyingVillageId).toBe(villageId);
    expect(returnEvent).toStrictEqual({
      origin_tile_id: targetTileId,
      target_tile_id: originTileId,
      original_movement_type: 'troopMovementOasisOccupation',
    });
  });
});

describe('adventure movement', () => {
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
      troops: [{ unitId: 'HERO', amount: 1, tileId: 1, sourceTileId: 1 }],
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
      troops: [
        {
          unitId: 'HERO',
          amount: 1,
          tileId: originTileId,
          sourceTileId: originTileId,
        },
      ],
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
      troops: [{ unitId: 'HERO', amount: 1, tileId: 1, sourceTileId: 1 }],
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

describe('relocation movement', () => {
  test('should update hero village_id and hero effects tile_id upon relocation', async () => {
    using database = await prepareTestDatabase();

    const initialVillageId = 1;
    const targetVillageId = 2;
    const sourceTileId = getVillageTileId(database, initialVillageId);

    const targetTileId = database.selectValue({
      sql: 'SELECT tile_id AS tileId FROM villages WHERE id = $targetVillageId;',
      bind: { $targetVillageId: targetVillageId },
      schema: z.number(),
    })!;

    const mockEvent = createTroopMovementRelocationEventMock({
      id: 1,
      startsAt: 1000,
      duration: 500,
      villageId: initialVillageId,
      originTileId: sourceTileId,
      targetTileId,
      troops: [
        {
          unitId: 'HERO',
          amount: 1,
          tileId: sourceTileId,
          sourceTileId,
        },
      ],
    });

    removeTroops(database, mockEvent.troops);
    relocationMovementResolver.resolve(database, mockEvent, createEvents);

    // Verify hero village_id update
    const heroVillageId = database.selectValue({
      sql: 'SELECT village_id FROM heroes WHERE player_id = $player_id;',
      bind: { $player_id: 1 }, // Assuming PLAYER_ID is 1
      schema: z.number(),
    });

    expect(heroVillageId).toBe(targetVillageId);

    // Verify hero effects tile_id update
    const effectTileIds = database.selectValues({
      sql: "SELECT tile_id FROM effects WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero');",
      schema: z.number(),
    });

    expect(effectTileIds.length).toBeGreaterThan(0);

    for (const effect of effectTileIds) {
      expect(effect).toBe(targetTileId);
    }

    // Verify hero troop location update
    const heroTroopTileId = database.selectValue({
      sql: "SELECT tile_id FROM troops WHERE unit_id = (SELECT id FROM unit_ids WHERE unit = 'HERO');",
      schema: z.number(),
    })!;

    expect(heroTroopTileId).toBe(targetTileId);

    const movementReport = database.selectObject({
      sql: `
        SELECT r.village_id, r.timestamp,
          rti.report_type, roi.report_outcome, mr.origin_tile_id,
          mr.target_tile_id, mr.movement_type, ui.unit AS unit_id, mru.amount
        FROM reports r
        JOIN report_type_ids rti ON rti.id = r.type_id
        JOIN report_outcome_ids roi ON roi.id = r.report_outcome_id
        JOIN movement_reports mr ON mr.report_id = r.id
        JOIN movement_report_units mru ON mru.movement_report_id = mr.id
        JOIN unit_ids ui ON ui.id = mru.unit_id
        WHERE rti.report_type = 'movement'
        ORDER BY r.id DESC LIMIT 1;
      `,
      schema: z.strictObject({
        village_id: z.int(),
        timestamp: z.int(),
        report_type: reportTypeSchema,
        report_outcome: reportOutcomeSchema,
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
        movement_type: z.string(),
        unit_id: unitIdSchema,
        amount: z.int(),
      }),
    })!;

    expect(movementReport).toStrictEqual({
      village_id: initialVillageId,
      timestamp: mockEvent.resolvesAt,
      report_type: 'movement',
      report_outcome: 'troopMovement',
      origin_tile_id: mockEvent.originTileId,
      target_tile_id: targetTileId,
      movement_type: 'relocation',
      unit_id: 'HERO',
      amount: 1,
    });
  });

  test('should move troop wheatProduction effects from origin village to target village', async () => {
    using database = await prepareTestDatabase();

    const sourceVillageId = 1;
    const targetVillageId = 2;
    const troopWheatConsumption = 7;

    const sourceTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
      bind: { $village_id: sourceVillageId },
      schema: villageSchema.shape.tileId,
    })!;

    const targetVillageTileId = database.selectValue({
      sql: `
        SELECT v.tile_id AS tileId
        FROM villages v
        WHERE v.id = $village_id;
      `,
      bind: { $village_id: targetVillageId },
      schema: z.number(),
    })!;

    setTroopWheatProductionEffectValue(database, sourceVillageId, 20);
    setTroopWheatProductionEffectValue(database, targetVillageId, 5);

    const sourceEffectBefore = getTroopWheatProductionEffectValue(
      database,
      sourceVillageId,
    );

    const targetEffectBefore = getTroopWheatProductionEffectValue(
      database,
      targetVillageId,
    );

    const mockEvent = createTroopMovementRelocationEventMock({
      id: 2,
      startsAt: 1000,
      duration: 500,
      villageId: sourceVillageId,
      originTileId: sourceTileId,
      targetTileId: targetVillageTileId,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: troopWheatConsumption,
          tileId: sourceTileId,
          sourceTileId,
        },
      ],
    });

    relocationMovementResolver.resolve(database, mockEvent, createEvents);

    expect(getTroopWheatProductionEffectValue(database, sourceVillageId)).toBe(
      sourceEffectBefore - troopWheatConsumption,
    );
    expect(getTroopWheatProductionEffectValue(database, targetVillageId)).toBe(
      targetEffectBefore + troopWheatConsumption,
    );
  });
});

describe('reinforcement movement', () => {
  test('should keep hero effects on origin village when hero is sent as reinforcement', async () => {
    using database = await prepareTestDatabase();

    const sourceVillageId = 1;
    const targetVillageId = 2;

    const sourceTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
      bind: { $village_id: sourceVillageId },
      schema: villageSchema.shape.tileId,
    })!;

    const targetVillageTileId = database.selectValue({
      sql: `
        SELECT v.tile_id AS tileId
        FROM villages v
        WHERE v.id = $village_id;
      `,
      bind: { $village_id: targetVillageId },
      schema: z.number(),
    })!;

    database.exec({
      sql: 'UPDATE heroes SET village_id = $village_id WHERE player_id = $player_id;',
      bind: { $village_id: sourceVillageId, $player_id: 1 },
    });

    database.exec({
      sql: "UPDATE effects SET tile_id = (SELECT tile_id FROM villages WHERE id = $village_id) WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero');",
      bind: { $village_id: sourceVillageId },
    });

    const sourceHeroEffectBeforeTileIds = database.selectValues({
      sql: "SELECT tile_id FROM effects WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero') AND tile_id = (SELECT tile_id FROM villages WHERE id = $village_id);",
      bind: { $village_id: sourceVillageId },
      schema: z.number(),
    });

    expect(sourceHeroEffectBeforeTileIds.length).toBeGreaterThan(0);

    const mockEvent = createTroopMovementReinforcementsEventMock({
      id: 1,
      startsAt: 1000,
      duration: 500,
      villageId: sourceVillageId,
      originTileId: sourceTileId,
      targetTileId: targetVillageTileId,
      troops: [
        {
          unitId: 'HERO',
          amount: 1,
          tileId: sourceTileId,
          sourceTileId,
        },
      ],
    });

    reinforcementMovementResolver.resolve(database, mockEvent, createEvents);

    const sourceHeroEffectAfterTileIds = database.selectValues({
      sql: "SELECT tile_id FROM effects WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero') AND tile_id = (SELECT tile_id FROM villages WHERE id = $village_id);",
      bind: { $village_id: sourceVillageId },
      schema: z.number(),
    });

    const targetHeroEffectAfterTileIds = database.selectValues({
      sql: "SELECT tile_id FROM effects WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero') AND tile_id = (SELECT tile_id FROM villages WHERE id = $village_id);",
      bind: { $village_id: targetVillageId },
      schema: z.number(),
    });

    expect(sourceHeroEffectAfterTileIds).toHaveLength(
      sourceHeroEffectBeforeTileIds.length,
    );
    expect(targetHeroEffectAfterTileIds).toHaveLength(0);

    const report = database.selectObject({
      sql: `
        SELECT rti.report_type, roi.report_outcome, mr.movement_type,
          mr.origin_tile_id, mr.target_tile_id, ui.unit AS unit_id, mru.amount
        FROM reports r
        JOIN report_type_ids rti ON rti.id = r.type_id
        JOIN report_outcome_ids roi ON roi.id = r.report_outcome_id
        JOIN movement_reports mr ON mr.report_id = r.id
        JOIN movement_report_units mru ON mru.movement_report_id = mr.id
        JOIN unit_ids ui ON ui.id = mru.unit_id
        WHERE rti.report_type = 'movement'
        ORDER BY r.id DESC LIMIT 1;
      `,
      schema: z.strictObject({
        report_type: reportTypeSchema,
        report_outcome: reportOutcomeSchema,
        movement_type: z.string(),
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
        unit_id: unitIdSchema,
        amount: z.int(),
      }),
    })!;

    expect(report).toStrictEqual({
      report_type: 'movement',
      report_outcome: 'troopMovement',
      movement_type: 'reinforcement',
      origin_tile_id: sourceTileId,
      target_tile_id: targetVillageTileId,
      unit_id: 'HERO',
      amount: 1,
    });
  });

  test('should not update hero village_id when hero is sent as reinforcement', async () => {
    using database = await prepareTestDatabase();

    const sourceVillageId = 1;
    const targetVillageId = 2;

    const sourceTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
      bind: { $village_id: sourceVillageId },
      schema: villageSchema.shape.tileId,
    })!;

    const targetVillageTileId = database.selectValue({
      sql: `
        SELECT v.tile_id AS tileId
        FROM villages v
        WHERE v.id = $village_id;
      `,
      bind: { $village_id: targetVillageId },
      schema: z.number(),
    })!;

    database.exec({
      sql: 'UPDATE heroes SET village_id = $village_id WHERE player_id = $player_id;',
      bind: { $village_id: sourceVillageId, $player_id: 1 },
    });

    const mockEvent = createTroopMovementReinforcementsEventMock({
      id: 1,
      startsAt: 1000,
      duration: 500,
      villageId: sourceVillageId,
      originTileId: sourceTileId,
      targetTileId: targetVillageTileId,
      troops: [
        {
          unitId: 'HERO',
          amount: 1,
          tileId: sourceTileId,
          sourceTileId,
        },
      ],
    });

    reinforcementMovementResolver.resolve(database, mockEvent, createEvents);

    const heroVillageId = database.selectValue({
      sql: 'SELECT village_id FROM heroes WHERE player_id = $player_id;',
      bind: { $player_id: 1 },
      schema: z.number(),
    });

    const reinforcedHeroAmount = database.selectValue({
      sql: `
        SELECT amount
        FROM troops
        WHERE
          tile_id = $tile_id
          AND source_tile_id = $source_tile_id
          AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'HERO');
      `,
      bind: {
        $tile_id: targetVillageTileId,
        $source_tile_id: sourceTileId,
      },
      schema: z.number(),
    });

    expect(heroVillageId).toBe(sourceVillageId);
    expect(reinforcedHeroAmount).toBe(1);
  });

  test('moves regular troop upkeep without charging animal reinforcements', async () => {
    using database = await prepareTestDatabase();

    const sourceVillageId = 1;
    const targetVillageId = 2;
    const troopWheatConsumption = 4;

    const sourceTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
      bind: { $village_id: sourceVillageId },
      schema: villageSchema.shape.tileId,
    })!;

    const targetVillageTileId = database.selectValue({
      sql: `
        SELECT v.tile_id AS tileId
        FROM villages v
        WHERE v.id = $village_id;
      `,
      bind: { $village_id: targetVillageId },
      schema: z.number(),
    })!;

    setTroopWheatProductionEffectValue(database, sourceVillageId, 12);
    setTroopWheatProductionEffectValue(database, targetVillageId, 3);

    const sourceEffectBefore = getTroopWheatProductionEffectValue(
      database,
      sourceVillageId,
    );

    const targetEffectBefore = getTroopWheatProductionEffectValue(
      database,
      targetVillageId,
    );

    const mockEvent = createTroopMovementReinforcementsEventMock({
      id: 2,
      startsAt: 1000,
      duration: 500,
      villageId: sourceVillageId,
      originTileId: sourceTileId,
      targetTileId: targetVillageTileId,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: troopWheatConsumption,
          tileId: sourceTileId,
          sourceTileId,
        },
        {
          unitId: 'WILD_BOAR',
          amount: 2,
          tileId: sourceTileId,
          sourceTileId,
        },
      ],
    });

    reinforcementMovementResolver.resolve(database, mockEvent, createEvents);

    expect(getTroopWheatProductionEffectValue(database, sourceVillageId)).toBe(
      sourceEffectBefore - troopWheatConsumption,
    );
    expect(getTroopWheatProductionEffectValue(database, targetVillageId)).toBe(
      targetEffectBefore + troopWheatConsumption,
    );
  });

  test('should keep troop wheatProduction effects on origin village when reinforcing an oasis', async () => {
    using database = await prepareTestDatabase();

    const sourceVillageId = 1;
    const owningVillageId = 2;
    const troopWheatConsumption = 4;

    const sourceTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
      bind: { $village_id: sourceVillageId },
      schema: villageSchema.shape.tileId,
    })!;

    const targetOasisTileId = database.selectValue({
      sql: 'SELECT tile_id FROM oasis WHERE village_id IS NULL LIMIT 1;',
      schema: z.number(),
    })!;

    database.exec({
      sql: 'UPDATE oasis SET village_id = $village_id WHERE tile_id = $tile_id;',
      bind: {
        $tile_id: targetOasisTileId,
        $village_id: owningVillageId,
      },
    });

    setTroopWheatProductionEffectValue(database, sourceVillageId, 12);
    setTroopWheatProductionEffectValue(database, owningVillageId, 3);

    const sourceEffectBefore = getTroopWheatProductionEffectValue(
      database,
      sourceVillageId,
    );

    const owningVillageEffectBefore = getTroopWheatProductionEffectValue(
      database,
      owningVillageId,
    );

    const mockEvent = createTroopMovementReinforcementsEventMock({
      id: 3,
      startsAt: 1000,
      duration: 500,
      villageId: sourceVillageId,
      originTileId: sourceTileId,
      targetTileId: targetOasisTileId,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: troopWheatConsumption,
          tileId: sourceTileId,
          sourceTileId,
        },
        {
          unitId: 'WILD_BOAR',
          amount: 2,
          tileId: sourceTileId,
          sourceTileId,
        },
      ],
    });

    reinforcementMovementResolver.resolve(database, mockEvent, createEvents);

    const reinforcedAmount = database.selectValue({
      sql: `
        SELECT amount
        FROM troops
        WHERE
          tile_id = $tile_id
          AND source_tile_id = $source_tile_id
          AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE');
      `,
      bind: {
        $source_tile_id: sourceTileId,
        $tile_id: targetOasisTileId,
      },
      schema: z.number(),
    });

    expect(reinforcedAmount).toBe(troopWheatConsumption);
    expect(getTroopWheatProductionEffectValue(database, sourceVillageId)).toBe(
      sourceEffectBefore,
    );
    expect(getTroopWheatProductionEffectValue(database, owningVillageId)).toBe(
      owningVillageEffectBefore,
    );
  });
});

describe('find new village movement', () => {
  test('charges settler upkeep until founding and preserves other troop upkeep', async () => {
    using database = await prepareTestDatabase();
    const sourceTileId = getVillageTileId(database, 1);
    const targetTileId = database.selectValue({
      sql: `
        SELECT t.id FROM tiles t
        WHERE t.type_id = (SELECT id FROM tile_type_ids WHERE type = 'free')
          AND NOT EXISTS (SELECT 1 FROM villages WHERE tile_id = t.id)
        LIMIT 1;
      `,
      schema: z.number(),
    })!;

    const startsAt = 1_000_000;
    const hour = 3_600_000;
    const resolvesAt = startsAt + hour;
    const wheatEffectId = database.selectValue({
      sql: selectWheatProductionEffectIdQuery,
      schema: z.number(),
    })!;

    database.exec({
      sql: `
        DELETE FROM effects WHERE effect_id IN (
          SELECT id FROM effect_ids
          WHERE effect IN ('wheatProduction', 'unitWheatConsumption')
        );
      `,
    });

    for (const [source, value] of [
      ['building', 100],
      ['troops', 10],
    ] as const) {
      database.exec({
        sql: insertEffectQuery,
        bind: {
          $effect_id: wheatEffectId,
          $value: value,
          $type: 'base',
          $scope: 'village',
          $source: source,
          $tile_id: sourceTileId,
          $source_specifier: 0,
        },
      });
    }

    database.exec({
      sql: `
        UPDATE resource_sites
        SET wood = 0, clay = 0, iron = 0, wheat = 100, updated_at = $starts_at
        WHERE tile_id = $tile_id;
      `,
      bind: { $tile_id: sourceTileId, $starts_at: startsAt },
    });

    findNewVillageMovementResolver.resolve(
      database,
      createTroopMovementFindNewVillageEventMock({
        villageId: 1,
        originTileId: sourceTileId,
        targetTileId,
        startsAt,
        duration: hour,
        resolvesAt,
        troops: [
          {
            unitId: 'GAUL_SETTLER',
            amount: 3,
            tileId: sourceTileId,
            sourceTileId,
          },
        ],
      }),
      createEvents,
    );

    // The elapsed hour consumes 10 wheat; subsequent hours consume only the remaining 7.
    expect(
      calculateResourceSiteResourcesAt(database, sourceTileId, resolvesAt)
        .currentWheat,
    ).toBe(190);
    expect(
      calculateResourceSiteResourcesAt(
        database,
        sourceTileId,
        resolvesAt + hour,
      ).currentWheat,
    ).toBe(283);
    expect(getTroopWheatProductionEffectValue(database, 1)).toBe(7);

    const newVillageId = database.selectValue({
      sql: 'SELECT id FROM villages WHERE tile_id = $tile_id;',
      bind: { $tile_id: targetTileId },
      schema: villageSchema.shape.id,
    })!;

    expect(getTroopWheatProductionEffectValue(database, newVillageId)).toBe(0);
  });

  test('should create a new village with building fields, resource site, and quests', async () => {
    using database = await prepareTestDatabase();

    // Pick a free tile that is not (0,0)
    const targetTile = database.selectObject({
      sql: "SELECT id, x, y, resource_field_composition_id FROM tiles WHERE type_id = (SELECT id FROM tile_type_ids WHERE type = 'free') AND NOT (x = 0 AND y = 0) LIMIT 1;",
      schema: z.strictObject({
        id: z.number(),
        x: z.number(),
        y: z.number(),
        resource_field_composition_id: z.number(),
      }),
    })!;

    const resolvesAt = 2000;

    // Set initial troop consumption for source village to 3 (3 settlers)
    setTroopWheatProductionEffectValue(database, 1, 3);

    const sourceTileId = getVillageTileId(database, 1);

    const mockEvent = createTroopMovementFindNewVillageEventMock({
      id: 1,
      startsAt: 1000,
      duration: 1000,
      villageId: 1, // existing village
      originTileId: sourceTileId,
      targetTileId: targetTile.id,
      troops: [],
    });

    findNewVillageMovementResolver.resolve(database, mockEvent, createEvents);

    // Verify village creation
    const newVillage = database.selectObject({
      sql: 'SELECT id, name, slug, tile_id FROM villages WHERE tile_id = $tile_id;',
      bind: { $tile_id: targetTile.id },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        name: villageSchema.shape.name,
        slug: villageSchema.shape.slug,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    expect(newVillage.name).toBe('New village');
    expect(newVillage.slug).toBe('v-2'); // 2nd village for player

    const villageFoundedReport = database.selectObject({
      sql: `
        SELECT r.village_id, r.timestamp, rti.report_type, roi.report_outcome,
          vfr.origin_tile_id, vfr.target_tile_id
        FROM reports r
        JOIN report_type_ids rti ON rti.id = r.type_id
        JOIN report_outcome_ids roi ON roi.id = r.report_outcome_id
        JOIN village_founding_reports vfr ON vfr.report_id = r.id
        WHERE rti.report_type = 'villageFounded'
        ORDER BY r.id DESC
        LIMIT 1;
      `,
      schema: z.strictObject({
        village_id: z.number(),
        timestamp: z.number(),
        report_type: reportTypeSchema,
        report_outcome: reportOutcomeSchema,
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
      }),
    })!;

    expect(villageFoundedReport).toStrictEqual({
      village_id: mockEvent.villageId,
      timestamp: mockEvent.resolvesAt,
      report_type: 'villageFounded',
      report_outcome: 'villageFounded',
      origin_tile_id: mockEvent.originTileId,
      target_tile_id: targetTile.id,
    });

    const gatheringExpeditionState = database.selectValue({
      sql: 'SELECT completed FROM gatherers_hut_expeditions WHERE village_id = $village_id;',
      bind: { $village_id: newVillage.id },
      schema: z.number(),
    })!;

    expect(gatheringExpeditionState).toBe(0);

    // Verify building fields
    const buildingFields = database.selectObjects({
      sql: 'SELECT field_id, building_id, level FROM building_fields WHERE village_id = $village_id;',
      bind: { $village_id: newVillage.id },
      schema: z.strictObject({
        field_id: z.number(),
        building_id: z.number(),
        level: z.number(),
      }),
    });

    // buildingFieldsFactory 'player' size creates 18 resource fields + Rally Point (39) + Main Building (38) + Wall (40) = 21 fields
    expect(buildingFields).toHaveLength(21);

    // Check Main Building level 1
    const mainBuilding = buildingFields.find((f) => f.field_id === 38);

    expect(mainBuilding?.level).toBe(1);

    // Verify resource site
    const resourceSite = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat, updated_at FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: targetTile.id },
      schema: z.strictObject({
        ...resourcesSchema.shape,
        updated_at: z.number(),
      }),
    })!;

    expect(resourceSite.wood).toBe(750);
    expect(resourceSite.updated_at).toBe(resolvesAt);

    // Verify quests
    const quests = database.selectObjects({
      sql: 'SELECT quest_id, completed_at FROM quests WHERE village_id = $village_id;',
      bind: { $village_id: newVillage.id },
      schema: z.strictObject({
        quest_id: questIdSchema,
        completed_at: z.number().nullable(),
      }),
    });

    // Check if some key quests are present
    const questIds = quests.map((q) => q.quest_id);

    expect(questIds).toContain('oneOf-MAIN_BUILDING-1');
    expect(questIds).toContain('oneOf-WHEAT_FIELD-1');

    // Main Building level 1 quest should be completed
    const mainBuildingQuest = quests.find(
      (q) => q.quest_id === 'oneOf-MAIN_BUILDING-1',
    );

    expect(mainBuildingQuest?.completed_at).toBe(resolvesAt);

    // Check building wheat consumption (population)
    const buildingWheatEffects = database.selectObjects({
      sql: `
        SELECT
          ei.effect AS id,
          e.value,
          et.type,
          es.scope,
          eso.source,
          e.tile_id AS tileId,
          e.source_specifier AS sourceSpecifier
        FROM effects e
          JOIN effect_ids ei ON e.effect_id = ei.id
          JOIN effect_type_ids et ON et.id = e.type_id
          JOIN effect_scope_ids es ON es.id = e.scope_id
          JOIN effect_source_ids eso ON eso.id = e.source_id
        WHERE
          e.tile_id = (SELECT tile_id FROM villages WHERE id = $villageId)
          AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'building')
          AND ei.effect = 'wheatProduction';
      `,
      bind: { $villageId: newVillage.id },
      schema: effectSchema,
    });

    // Main Building level 1 (2) + Rally Point level 1 (1) = 3
    expect(buildingWheatEffects.length).toBeGreaterThan(0);

    // Find the one with source_specifier 0 (base effect)
    const baseBuildingEffect = buildingWheatEffects.find(
      (e) => e.sourceSpecifier === 0,
    );

    expect(baseBuildingEffect).toBeDefined();
    expect(baseBuildingEffect!.value).toBe(-3);

    // Verify troop consumption (should be 0 since no troops were at the tile)
    const troopWheatEffects = database.selectObjects({
      sql: `
        SELECT
          ei.effect AS id,
          e.value,
          et.type,
          es.scope,
          eso.source,
          e.tile_id AS tileId,
          e.source_specifier AS sourceSpecifier
        FROM effects e
          JOIN effect_ids ei ON e.effect_id = ei.id
          JOIN effect_type_ids et ON et.id = e.type_id
          JOIN effect_scope_ids es ON es.id = e.scope_id
          JOIN effect_source_ids eso ON eso.id = e.source_id
        WHERE
          e.tile_id = (SELECT tile_id FROM villages WHERE id = $villageId)
          AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
          AND ei.effect = 'wheatProduction';
      `,
      bind: { $villageId: newVillage.id },
      schema: effectSchema,
    });

    expect(troopWheatEffects).toHaveLength(1);
    expect(troopWheatEffects[0].sourceSpecifier).toBe(0);
    expect(troopWheatEffects[0].value).toBe(0);

    // Verify troop consumption in source village
    const sourceTroopWheatEffects = database.selectValues({
      sql: "SELECT e.value FROM effects e JOIN effect_ids ei ON e.effect_id = ei.id WHERE e.tile_id = (SELECT tile_id FROM villages WHERE id = 1) AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops') AND ei.effect = 'wheatProduction';",
      schema: z.number(),
    });

    // Assuming initial value was 3 (for 3 settlers)
    expect(sourceTroopWheatEffects[0]).toBe(0);
  });
});

const clearDefenses = (database: DbFacade, tile: number) => {
  database.exec({
    sql: 'DELETE FROM troops WHERE tile_id = $tile',
    bind: { $tile: tile },
  });
  database.exec({
    sql: `
      UPDATE building_fields
      SET level = 0
      WHERE village_id = (SELECT id FROM villages WHERE tile_id = $tile)
        AND (field_id = 40 OR building_id IN (
          SELECT id FROM building_ids
          WHERE building IN ('RESIDENCE', 'PALACE', 'COMMAND_CENTER')
        ));
    `,
    bind: { $tile: tile },
  });
};

describe('attack movement', () => {
  test('a wiped-out attack records losses and releases upkeep without a return', async () => {
    using database = await prepareTestDatabase();
    const originTileId = getVillageTileId(database, 1);
    const targetTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE id <> 1 LIMIT 1',
      schema: tileIdSchema,
    })!;
    clearDefenses(database, targetTileId);
    setTroopWheatProductionEffectValue(database, 1, 10);
    const event = createTroopMovementAttackEventMock({
      id: 9,
      villageId: 1,
      startsAt: 5000,
      duration: 500,
      originTileId,
      targetTileId,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: 1,
          tileId: originTileId,
          sourceTileId: originTileId,
        },
      ],
    });
    attackMovementResolver.resolve(database, event, createEvents);
    expect(getTroopWheatProductionEffectValue(database, 1)).toBe(9);
    expect(
      database.selectValue({
        sql: "SELECT count(*) FROM events WHERE type = 'troopMovementReturn'",
        schema: z.number(),
      }),
    ).toBe(0);
    expect(
      database.selectValue({
        sql: 'SELECT amount_after FROM battle_report_units ORDER BY battle_participant_id DESC LIMIT 1',
        schema: z.number(),
      }),
    ).toBe(0);
  });

  test('a raid removes only reported casualties from stationed troops', async () => {
    using database = await prepareTestDatabase();
    const originTileId = getVillageTileId(database, 1);
    const targetTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE id <> 1 LIMIT 1',
      schema: tileIdSchema,
    })!;
    clearDefenses(database, targetTileId);
    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        SELECT $tile, $tile, id, 20 FROM unit_ids WHERE unit = 'LEGIONNAIRE';
      `,
      bind: { $tile: targetTileId },
    });
    const event = createTroopMovementRaidEventMock({
      id: 9,
      villageId: 1,
      startsAt: 5000,
      duration: 500,
      originTileId,
      targetTileId,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: 20,
          tileId: originTileId,
          sourceTileId: originTileId,
        },
      ],
    });
    raidMovementResolver.resolve(database, event, createEvents);
    const survivors = database.selectValue({
      sql: 'SELECT amount FROM troops WHERE tile_id = $tile',
      bind: { $tile: targetTileId },
      schema: z.number(),
    })!;
    expect(survivors).toBeGreaterThan(0);
    expect(survivors).toBeLessThan(20);
    expect(
      database.selectValue({
        sql: `
          SELECT u.amount_after
          FROM battle_report_units u
          JOIN battle_report_participants p ON p.id = u.battle_participant_id
          WHERE p.tile_id = $tile
          ORDER BY p.id DESC LIMIT 1;
        `,
        bind: { $tile: targetTileId },
        schema: z.number(),
      }),
    ).toBe(survivors);
  });
  test('should create a return event starting at the attack resolution time', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;

    const mockEvent = createTroopMovementAttackEventMock({
      id: 2,
      startsAt: 5000,
      duration: 500,
      villageId,
      originTileId: getVillageTileId(database, villageId),
      troops: [
        { unitId: 'LEGIONNAIRE', amount: 10, tileId: 1, sourceTileId: 1 },
      ],
      targetTileId: getTileIdByCoordinates(database, { x: 0, y: 1 }),
    });

    clearDefenses(database, mockEvent.targetTileId);
    attackMovementResolver.resolve(database, mockEvent, createEvents);

    const returnEventRow = database.selectObject({
      sql: "SELECT id, type, starts_at, duration, (starts_at + duration) AS resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn' LIMIT 1;",
      schema: baseEventRowSchema,
    })!;

    const returnEvent = mapEventRowToTypedEvent(
      returnEventRow,
    ) as GameEvent<'troopMovementReturn'>;

    expect(returnEvent.startsAt).toBe(mockEvent.resolvesAt);
    expect(returnEvent.targetTileId).toBe(
      getVillageTileId(database, villageId),
    );
  });

  test('should loot target resources, create a battle report, and carry loot home on return', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const originTileId = getVillageTileId(database, villageId);
    const target = database.selectObject({
      sql: 'SELECT id, tile_id FROM villages WHERE id != $village_id LIMIT 1;',
      bind: { $village_id: villageId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const resolvesAt = 5500;

    database.exec({
      sql: `
        UPDATE resource_sites
        SET wood = 100, clay = 100, iron = 100, wheat = 100, updated_at = $updated_at
        WHERE tile_id = $tile_id;
      `,
      bind: {
        $tile_id: target.tile_id,
        $updated_at: resolvesAt,
      },
    });

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE
          tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND effect_id = (SELECT id FROM effect_ids WHERE effect = 'crannyCapacity');
      `,
      bind: { $village_id: target.id },
    });

    const mockEvent = createTroopMovementAttackEventMock({
      id: 4,
      startsAt: 5000,
      duration: 500,
      villageId,
      originTileId,
      targetTileId: target.tile_id,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: 10,
          tileId: originTileId,
          sourceTileId: originTileId,
        },
      ],
    });

    clearDefenses(database, mockEvent.targetTileId);
    attackMovementResolver.resolve(database, mockEvent, createEvents);

    const targetResources = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: target.tile_id },
      schema: resourcesSchema,
    })!;

    expect(targetResources).toStrictEqual({
      wood: 0,
      clay: 0,
      iron: 0,
      wheat: 0,
    });

    const battleReport = database.selectObject({
      sql: `
        SELECT
          r.id,
          r.village_id,
          r.timestamp,
          rti.report_type,
          roi.report_outcome,
          br.origin_tile_id,
          br.target_tile_id,
          br.is_raid,
          br.loot_wood,
          br.loot_clay,
          br.loot_iron,
          br.loot_wheat,
          ui.unit AS attacker_unit_id,
          bru.amount_before,
          bru.amount_after
        FROM reports r
        JOIN report_type_ids rti ON rti.id = r.type_id
        JOIN report_outcome_ids roi ON roi.id = r.report_outcome_id
        JOIN battle_reports br ON br.report_id = r.id
        JOIN battle_report_participants brp
          ON brp.battle_id = br.id
          AND brp.tile_id = br.origin_tile_id
        JOIN battle_report_units bru ON bru.battle_participant_id = brp.id
        JOIN unit_ids ui ON ui.id = bru.unit_id
        WHERE rti.report_type = 'battle'
        ORDER BY r.id DESC
        LIMIT 1;
      `,
      schema: z.strictObject({
        id: z.number(),
        village_id: z.number(),
        timestamp: z.number(),
        report_type: reportTypeSchema,
        report_outcome: reportOutcomeSchema,
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
        is_raid: z.number(),
        loot_wood: resourcesSchema.shape.wood,
        loot_clay: resourcesSchema.shape.clay,
        loot_iron: resourcesSchema.shape.iron,
        loot_wheat: resourcesSchema.shape.wheat,
        attacker_unit_id: unitIdSchema,
        amount_before: z.number(),
        amount_after: z.number(),
      }),
    })!;

    expect(battleReport).toStrictEqual({
      id: battleReport.id,
      village_id: villageId,
      timestamp: resolvesAt,
      report_type: 'battle',
      report_outcome: 'attackerNoLoss',
      origin_tile_id: originTileId,
      target_tile_id: target.tile_id,
      is_raid: 0,
      loot_wood: 100,
      loot_clay: 100,
      loot_iron: 100,
      loot_wheat: 100,
      attacker_unit_id: 'LEGIONNAIRE',
      amount_before: 10,
      amount_after: 10,
    });

    const fullReport = getReport(
      database,
      createControllerArgs<'/reports/:reportId'>({
        path: { reportId: battleReport.id },
      }),
    )!;

    if (fullReport.type !== 'battle') {
      throw new Error('Expected battle report');
    }

    expect(fullReport.battle.outcome.loot).toStrictEqual([100, 100, 100, 100]);
    expect(fullReport.battle.attacker.troops.units).toContainEqual({
      unitId: 'LEGIONNAIRE',
      amountBefore: 10,
      amountAfter: 10,
      amountHospitalized: 0,
      amountImprisoned: 0,
      amountBandaged: 0,
      amountConsumed: 0,
    });
    expect(fullReport.battle.defender.village.tileId).toBe(target.tile_id);

    const returnEventRow = database.selectObject({
      sql: "SELECT id, type, starts_at, duration, (starts_at + duration) AS resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn' LIMIT 1;",
      schema: baseEventRowSchema,
    })!;

    const returnEvent = mapEventRowToTypedEvent(
      returnEventRow,
    ) as GameEvent<'troopMovementReturn'>;

    database.exec({
      sql: `
        UPDATE resource_sites
        SET wood = 0, clay = 0, iron = 0, wheat = 0, updated_at = $updated_at
        WHERE tile_id = $tile_id;
      `,
      bind: {
        $tile_id: originTileId,
        $updated_at: returnEvent.resolvesAt,
      },
    });

    returnMovementResolver.resolve(database, returnEvent, createEvents);

    const originResources = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: originTileId },
      schema: resourcesSchema,
    })!;

    expect(originResources).toStrictEqual({
      wood: 100,
      clay: 100,
      iron: 100,
      wheat: 100,
    });
  });

  test('should subtract target village cranny capacity from total loot', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const originTileId = getVillageTileId(database, villageId);
    const target = database.selectObject({
      sql: 'SELECT id, tile_id FROM villages WHERE id != $village_id LIMIT 1;',
      bind: { $village_id: villageId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const resolvesAt = 5500;

    database.exec({
      sql: `
        UPDATE resource_sites
        SET wood = 100, clay = 100, iron = 100, wheat = 100, updated_at = $updated_at
        WHERE tile_id = $tile_id;
      `,
      bind: {
        $tile_id: target.tile_id,
        $updated_at: resolvesAt,
      },
    });

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE
          tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND effect_id = (SELECT id FROM effect_ids WHERE effect = 'crannyCapacity');
      `,
      bind: { $village_id: target.id },
    });

    database.exec({
      sql: `
        INSERT INTO effects (effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
        VALUES (
          (SELECT id FROM effect_ids WHERE effect = 'crannyCapacity'),
          100,
          (SELECT id FROM effect_type_ids WHERE type = 'base'),
          (SELECT id FROM effect_scope_ids WHERE scope = 'village'),
          (SELECT id FROM effect_source_ids WHERE source = 'building'),
          (SELECT tile_id FROM villages WHERE id = $village_id),
          19
        );
      `,
      bind: { $village_id: target.id },
    });

    const mockEvent = createTroopMovementAttackEventMock({
      id: 6,
      startsAt: 5000,
      duration: 500,
      villageId,
      originTileId,
      targetTileId: target.tile_id,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: 10,
          tileId: originTileId,
          sourceTileId: originTileId,
        },
      ],
    });

    clearDefenses(database, mockEvent.targetTileId);
    attackMovementResolver.resolve(database, mockEvent, createEvents);

    const targetResources = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: target.tile_id },
      schema: resourcesSchema,
    })!;

    expect(targetResources).toStrictEqual({
      wood: 25,
      clay: 25,
      iron: 25,
      wheat: 25,
    });

    const battleReport = database.selectObject({
      sql: `
        SELECT
          br.loot_wood,
          br.loot_clay,
          br.loot_iron,
          br.loot_wheat
        FROM battle_reports br
        JOIN reports r ON r.id = br.report_id
        ORDER BY r.id DESC
        LIMIT 1;
      `,
      schema: z.strictObject({
        loot_wood: resourcesSchema.shape.wood,
        loot_clay: resourcesSchema.shape.clay,
        loot_iron: resourcesSchema.shape.iron,
        loot_wheat: resourcesSchema.shape.wheat,
      }),
    })!;

    expect(battleReport).toStrictEqual({
      loot_wood: 75,
      loot_clay: 75,
      loot_iron: 75,
      loot_wheat: 75,
    });

    const returnEventRow = database.selectObject({
      sql: "SELECT id, type, starts_at, duration, (starts_at + duration) AS resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn' LIMIT 1;",
      schema: baseEventRowSchema,
    })!;

    const returnEvent = mapEventRowToTypedEvent(
      returnEventRow,
    ) as GameEvent<'troopMovementReturn'>;

    expect(returnEvent.loot).toStrictEqual([75, 75, 75, 75]);
  });
});

describe('raid movement', () => {
  test('should create a return event starting at the raid resolution time', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;

    const mockEvent = createTroopMovementRaidEventMock({
      id: 3,
      startsAt: 10_000,
      duration: 200,
      villageId,
      originTileId: getVillageTileId(database, villageId),
      troops: [
        { unitId: 'LEGIONNAIRE', amount: 5, tileId: 1, sourceTileId: 1 },
      ],
      targetTileId: getTileIdByCoordinates(database, { x: 0, y: 1 }),
    });

    clearDefenses(database, mockEvent.targetTileId);
    raidMovementResolver.resolve(database, mockEvent, createEvents);

    const returnEventRow = database.selectObject({
      sql: "SELECT id, type, starts_at, duration, (starts_at + duration) AS resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn' LIMIT 1;",
      schema: baseEventRowSchema,
    })!;

    const returnEvent = mapEventRowToTypedEvent(
      returnEventRow,
    ) as GameEvent<'troopMovementReturn'>;

    expect(returnEvent.startsAt).toBe(mockEvent.resolvesAt);
    expect(returnEvent.targetTileId).toBe(
      getVillageTileId(database, villageId),
    );

    const battleReport = database.selectObject({
      sql: `
        SELECT br.is_raid
        FROM battle_reports br
        JOIN reports r ON r.id = br.report_id
        ORDER BY r.id DESC
        LIMIT 1;
      `,
      schema: z.strictObject({ is_raid: z.number() }),
    })!;

    expect(battleReport.is_raid).toBe(1);
  });

  test('should loot an oasis resource site and carry loot home on return', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const originTileId = getVillageTileId(database, villageId);
    const targetOasisTileId = database.selectValue({
      sql: `
        SELECT DISTINCT o.tile_id
        FROM oasis o
        JOIN resource_sites rs ON rs.tile_id = o.tile_id
        WHERE o.village_id IS NULL
        LIMIT 1;
      `,
      schema: z.number(),
    })!;

    const resolvesAt = 7500;

    database.exec({
      sql: `
        UPDATE resource_sites
        SET wood = 80, clay = 20, iron = 0, wheat = 300, updated_at = $updated_at
        WHERE tile_id = $tile_id;
      `,
      bind: {
        $tile_id: targetOasisTileId,
        $updated_at: resolvesAt,
      },
    });

    const mockEvent = createTroopMovementRaidEventMock({
      id: 5,
      startsAt: 7000,
      duration: 500,
      villageId,
      originTileId,
      targetTileId: targetOasisTileId,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: 4,
          tileId: originTileId,
          sourceTileId: originTileId,
        },
      ],
    });

    clearDefenses(database, mockEvent.targetTileId);
    raidMovementResolver.resolve(database, mockEvent, createEvents);

    const targetResources = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: targetOasisTileId },
      schema: resourcesSchema,
    })!;

    expect(targetResources).toStrictEqual({
      wood: 0,
      clay: 0,
      iron: 0,
      wheat: 200,
    });

    const battleReport = database.selectObject({
      sql: `
        SELECT
          br.target_tile_id,
          br.is_raid,
          br.loot_wood,
          br.loot_clay,
          br.loot_iron,
          br.loot_wheat
        FROM battle_reports br
        JOIN reports r ON r.id = br.report_id
        ORDER BY r.id DESC
        LIMIT 1;
      `,
      schema: z.strictObject({
        target_tile_id: tileIdSchema,
        is_raid: z.number(),
        loot_wood: resourcesSchema.shape.wood,
        loot_clay: resourcesSchema.shape.clay,
        loot_iron: resourcesSchema.shape.iron,
        loot_wheat: resourcesSchema.shape.wheat,
      }),
    })!;

    expect(battleReport).toStrictEqual({
      target_tile_id: targetOasisTileId,
      is_raid: 1,
      loot_wood: 80,
      loot_clay: 20,
      loot_iron: 0,
      loot_wheat: 100,
    });

    const returnEventRow = database.selectObject({
      sql: "SELECT id, type, starts_at, duration, (starts_at + duration) AS resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn' LIMIT 1;",
      schema: baseEventRowSchema,
    })!;

    const returnEvent = mapEventRowToTypedEvent(
      returnEventRow,
    ) as GameEvent<'troopMovementReturn'>;

    expect(returnEvent.loot).toStrictEqual([80, 20, 0, 100]);

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE
          (
            tile_id = $tile_id
            OR scope_id IN (SELECT id FROM effect_scope_ids WHERE scope IN ('kingdom', 'server'))
          )
          AND effect_id IN (
            SELECT id
            FROM effect_ids
            WHERE effect IN (
              'warehouseCapacity',
              'granaryCapacity',
              'woodProduction',
              'clayProduction',
              'ironProduction',
              'wheatProduction'
            )
          );
      `,
      bind: { $tile_id: originTileId },
    });

    database.exec({
      sql: `
        INSERT INTO effects (effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
        SELECT
          ei.id,
          CASE
            WHEN ei.effect IN ('warehouseCapacity', 'granaryCapacity') THEN 1000
            ELSE 20
            END,
          (SELECT id FROM effect_type_ids WHERE type = 'base'),
          (SELECT id FROM effect_scope_ids WHERE scope = 'village'),
          (SELECT id FROM effect_source_ids WHERE source = 'building'),
          $tile_id,
          0
        FROM effect_ids ei
        WHERE ei.effect IN (
          'warehouseCapacity',
          'granaryCapacity',
          'woodProduction',
          'clayProduction',
          'ironProduction',
          'wheatProduction'
        );
      `,
      bind: { $tile_id: originTileId },
    });

    database.exec({
      sql: `
        UPDATE resource_sites
        SET
          wood = 930,
          clay = 950,
          iron = 990,
          wheat = 850,
          updated_at = $updated_at
        WHERE tile_id = $tile_id;
      `,
      bind: {
        $tile_id: originTileId,
        $updated_at: returnEvent.resolvesAt - 3_600_000,
      },
    });

    returnMovementResolver.resolve(database, returnEvent, createEvents);

    const originResources = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: originTileId },
      schema: resourcesSchema,
    })!;

    expect(originResources).toStrictEqual({
      wood: 1000,
      clay: 990,
      iron: 1000,
      wheat: 970,
    });
  });

  test('should calculate latest oasis resources from production and storage effects before looting', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const originTileId = getVillageTileId(database, villageId);
    const targetOasisTileId = database.selectValue({
      sql: `
        SELECT DISTINCT o.tile_id
        FROM oasis o
        JOIN resource_sites rs ON rs.tile_id = o.tile_id
        WHERE o.village_id IS NULL
        LIMIT 1;
      `,
      schema: z.number(),
    })!;

    const resolvesAt = 7500;

    database.exec({
      sql: `
        UPDATE resource_sites
        SET wood = 0, clay = 0, iron = 0, wheat = 0, updated_at = $updated_at
        WHERE tile_id = $tile_id;
      `,
      bind: {
        $tile_id: targetOasisTileId,
        $updated_at: resolvesAt - 3_600_000,
      },
    });

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE
          source_id = (SELECT id FROM effect_source_ids WHERE source = 'oasis')
          AND tile_id = $tile_id
          AND source_specifier = $tile_id;
      `,
      bind: { $tile_id: targetOasisTileId },
    });

    database.exec({
      sql: `
        INSERT INTO effects (effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
        SELECT
          ei.id,
          CASE
            WHEN ei.effect IN ('warehouseCapacity', 'granaryCapacity') THEN 1000
            ELSE 40
            END,
          (SELECT id FROM effect_type_ids WHERE type = 'base'),
          (SELECT id FROM effect_scope_ids WHERE scope = 'village'),
          (SELECT id FROM effect_source_ids WHERE source = 'oasis'),
          $tile_id,
          $tile_id
        FROM effect_ids ei
        WHERE ei.effect IN (
          'warehouseCapacity',
          'granaryCapacity',
          'woodProduction',
          'clayProduction',
          'ironProduction',
          'wheatProduction'
        );
      `,
      bind: { $tile_id: targetOasisTileId },
    });

    const mockEvent = createTroopMovementRaidEventMock({
      id: 7,
      startsAt: 7000,
      duration: 500,
      villageId,
      originTileId,
      targetTileId: targetOasisTileId,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: 1,
          tileId: originTileId,
          sourceTileId: originTileId,
        },
      ],
    });

    clearDefenses(database, mockEvent.targetTileId);
    raidMovementResolver.resolve(database, mockEvent, createEvents);

    const targetResources = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: targetOasisTileId },
      schema: resourcesSchema,
    })!;

    expect(targetResources).toStrictEqual({
      wood: 27,
      clay: 27,
      iron: 28,
      wheat: 28,
    });

    const returnEventRow = database.selectObject({
      sql: "SELECT id, type, starts_at, duration, (starts_at + duration) AS resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn' LIMIT 1;",
      schema: baseEventRowSchema,
    })!;

    const returnEvent = mapEventRowToTypedEvent(
      returnEventRow,
    ) as GameEvent<'troopMovementReturn'>;

    expect(returnEvent.loot).toStrictEqual([13, 13, 12, 12]);
  });

  test('should cap latest oasis resources at the 2000 storage limit before looting', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const originTileId = getVillageTileId(database, villageId);
    const targetOasisTileId = database.selectValue({
      sql: `
        SELECT DISTINCT o.tile_id
        FROM oasis o
        JOIN resource_sites rs ON rs.tile_id = o.tile_id
        WHERE o.village_id IS NULL
        LIMIT 1;
      `,
      schema: z.number(),
    })!;

    const resolvesAt = 7500;

    database.exec({
      sql: `
        UPDATE resource_sites
        SET wood = 1990, clay = 1990, iron = 1990, wheat = 1990, updated_at = $updated_at
        WHERE tile_id = $tile_id;
      `,
      bind: {
        $tile_id: targetOasisTileId,
        $updated_at: resolvesAt - 3_600_000,
      },
    });

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE
          (
            tile_id = $tile_id
            OR scope_id IN (SELECT id FROM effect_scope_ids WHERE scope IN ('kingdom', 'server'))
          )
          AND effect_id IN (
            SELECT id
            FROM effect_ids
            WHERE effect IN (
              'warehouseCapacity',
              'granaryCapacity',
              'woodProduction',
              'clayProduction',
              'ironProduction',
              'wheatProduction'
            )
          );
      `,
      bind: { $tile_id: targetOasisTileId },
    });

    database.exec({
      sql: `
        INSERT INTO effects (effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
        SELECT
          ei.id,
          CASE
            WHEN ei.effect IN ('warehouseCapacity', 'granaryCapacity') THEN 2000
            ELSE 40
            END,
          (SELECT id FROM effect_type_ids WHERE type = 'base'),
          (SELECT id FROM effect_scope_ids WHERE scope = 'village'),
          (SELECT id FROM effect_source_ids WHERE source = 'oasis'),
          $tile_id,
          $tile_id
        FROM effect_ids ei
        WHERE ei.effect IN (
          'warehouseCapacity',
          'granaryCapacity',
          'woodProduction',
          'clayProduction',
          'ironProduction',
          'wheatProduction'
        );
      `,
      bind: { $tile_id: targetOasisTileId },
    });

    const mockEvent = createTroopMovementRaidEventMock({
      id: 8,
      startsAt: 7000,
      duration: 500,
      villageId,
      originTileId,
      targetTileId: targetOasisTileId,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: 1,
          tileId: originTileId,
          sourceTileId: originTileId,
        },
      ],
    });

    clearDefenses(database, mockEvent.targetTileId);
    raidMovementResolver.resolve(database, mockEvent, createEvents);

    const targetResources = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: targetOasisTileId },
      schema: resourcesSchema,
    })!;

    expect(targetResources).toStrictEqual({
      wood: 1987,
      clay: 1987,
      iron: 1988,
      wheat: 1988,
    });

    const returnEventRow = database.selectObject({
      sql: "SELECT id, type, starts_at, duration, (starts_at + duration) AS resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn' LIMIT 1;",
      schema: baseEventRowSchema,
    })!;

    const returnEvent = mapEventRowToTypedEvent(
      returnEventRow,
    ) as GameEvent<'troopMovementReturn'>;

    expect(returnEvent.loot).toStrictEqual([13, 13, 12, 12]);
  });
});
