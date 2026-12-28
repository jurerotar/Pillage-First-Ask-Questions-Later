import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  getTestVillage,
  prepareTestDatabase,
  setTestBuildingLevel,
  setTestVillageResources,
  setTestWoundedTroopAmount,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import { createTroopTrainingEventMock } from '@pillage-first/mocks/event';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { setDeveloperSetting } from '../../../../cache/developer-settings-cache';
import { selectWheatProductionEffectIdQuery } from '../../../../queries/effect-queries';
import {
  getCreationRules,
  getDatabaseChangeCount,
  insertEventsWithSideEffects,
} from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { insertEvents } from '../../../../utils/insert-events';
import { calculateResourceSiteResourcesAt } from '../../../../utils/resource-site';
import { getVillageTileId } from '../../../../utils/village';
import { troopTrainingEventResolver } from '../troop-training-resolver';

describe('creation validation', () => {
  test('allows healing all remaining wounded troops in one batch', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
    const now = Date.now();
    setTestBuildingLevel(database, villageId, 'HOSPITAL', 10);
    setTestWoundedTroopAmount(database, villageId, 'PHALANX', 4, now);
    const event = createTroopTrainingEventMock({
      villageId,
      buildingId: 'HOSPITAL',
      durationEffectId: 'hospitalTrainingDuration',
      unitId: 'PHALANX',
      amount: 4,
    });

    expect(getCreationRules(database, event).validate(now)).toStrictEqual([]);
  });

  test('rejects excess healing without consuming wounded troops or scheduling training', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
    setTestBuildingLevel(database, villageId, 'HOSPITAL', 10);
    setTestWoundedTroopAmount(database, villageId, 'PHALANX', 4, Date.now());
    const before = getDatabaseChangeCount(database);

    expect(() =>
      createEvents<'troopTraining'>(database, {
        type: 'troopTraining',
        villageId,
        buildingId: 'HOSPITAL',
        durationEffectId: 'hospitalTrainingDuration',
        unitId: 'PHALANX',
        amount: 5,
        batchId: 'excess-healing',
      }),
    ).toThrow('Not enough wounded troops available');
    expect(getDatabaseChangeCount(database)).toBe(before);
  });

  test('rejects unaffordable training without advancing ten-unit quests or charging resources', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId, tileId } = getTestVillage(database);
    const now = Date.now();
    using _clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    setDeveloperSetting(database, 'isFreeUnitTrainingEnabled', false);
    setTestBuildingLevel(database, villageId, 'BARRACKS', 1, 19);
    setTestVillageResources(
      database,
      tileId,
      { wood: 0, clay: 0, iron: 0, wheat: 0 },
      now,
    );
    const before = getDatabaseChangeCount(database);

    expect(() =>
      createEvents<'troopTraining'>(database, {
        type: 'troopTraining',
        villageId,
        buildingId: 'BARRACKS',
        durationEffectId: 'barracksTrainingDuration',
        unitId: 'PHALANX',
        amount: 10,
        batchId: 'unaffordable-training',
      }),
    ).toThrow('Not enough resources');
    expect(getDatabaseChangeCount(database)).toBe(before);
  });

  test('rejects infantry training without a barracks', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = createTestVillage(
      database,
      'Village without barracks',
    );
    const event = createTroopTrainingEventMock({
      villageId,
      unitId: 'PHALANX',
      buildingId: 'BARRACKS',
      durationEffectId: 'barracksTrainingDuration',
    });

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Unit training building does not exist']);
  });

  const validateHealing = (
    database: Awaited<ReturnType<typeof prepareTestDatabase>>,
    tribe: 'gauls' | 'spartans',
    unitId: 'PHALANX' | 'HOPLITE' | 'GAUL_SETTLER',
    buildingId: 'HOSPITAL' | 'ASCLEPEION',
  ) => {
    const { id: villageId } = getTestVillage(database);
    const now = Date.now();

    database.exec({
      sql: 'UPDATE players SET tribe_id = (SELECT id FROM tribe_ids WHERE tribe = $tribe) WHERE id = $player_id',
      bind: { $tribe: tribe, $player_id: PLAYER_ID },
    });
    setTestBuildingLevel(database, villageId, buildingId, 10);
    setTestWoundedTroopAmount(database, villageId, unitId, 1, now);

    const event = createTroopTrainingEventMock({
      villageId,
      unitId,
      buildingId,
      amount: 1,
      durationEffectId: 'hospitalTrainingDuration',
    });

    return getCreationRules(database, event).validate(now);
  };

  test('allows Gauls to heal infantry at the Hospital', async () => {
    using database = await prepareTestDatabase();

    expect(
      validateHealing(database, 'gauls', 'PHALANX', 'HOSPITAL'),
    ).toStrictEqual([]);
  });

  test('rejects Gauls using the Asclepeion', async () => {
    using database = await prepareTestDatabase();

    expect(
      validateHealing(database, 'gauls', 'PHALANX', 'ASCLEPEION'),
    ).toStrictEqual(['Asclepeion can only be used by Spartans']);
  });

  test('allows Spartans to heal infantry at the Asclepeion', async () => {
    using database = await prepareTestDatabase();

    expect(
      validateHealing(database, 'spartans', 'HOPLITE', 'ASCLEPEION'),
    ).toStrictEqual([]);
  });

  test('rejects Spartans using the Hospital', async () => {
    using database = await prepareTestDatabase();

    expect(
      validateHealing(database, 'spartans', 'HOPLITE', 'HOSPITAL'),
    ).toStrictEqual(['Spartans must use the Asclepeion']);
  });

  test('rejects healing settlers at the Hospital', async () => {
    using database = await prepareTestDatabase();

    expect(
      validateHealing(database, 'gauls', 'GAUL_SETTLER', 'HOSPITAL'),
    ).toStrictEqual(['Only infantry and cavalry can be healed']);
  });

  test('troopTraining - returns an error if unit does not belong to village tribe', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    const event = createTroopTrainingEventMock({
      villageId,
      unitId: 'LEGIONNAIRE',
    });

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Unit does not belong to village tribe']);
  });

  test('troopTraining - returns an error if unit is not researched', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    const event = createTroopTrainingEventMock({
      villageId,
      unitId: 'SWORDSMAN',
    });

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Unit is not researched']);
  });

  test('troopTraining - returns an error if training building does not match unit category', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    setTestBuildingLevel(database, villageId, 'STABLE', 1);

    const event = createTroopTrainingEventMock({
      villageId,
      unitId: 'PHALANX',
      buildingId: 'STABLE',
      durationEffectId: 'stableTrainingDuration',
    });

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Unit training building does not match unit category']);
  });

  test('troopTraining - returns an error if duration effect does not match training building', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    setTestBuildingLevel(database, villageId, 'BARRACKS', 1);

    const event = createTroopTrainingEventMock({
      villageId,
      unitId: 'PHALANX',
      buildingId: 'BARRACKS',
      durationEffectId: 'stableTrainingDuration',
    });

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Unit training duration effect does not match building']);
  });

  test('troopTraining - returns an error if recruitment building requirements are missing', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    setTestBuildingLevel(database, villageId, 'RESIDENCE', 9);

    const event = createTroopTrainingEventMock({
      villageId,
      unitId: 'GAUL_SETTLER',
      buildingId: 'RESIDENCE',
      durationEffectId: 'residenceTrainingDuration',
    });

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Unit recruitment requirements are not met']);
  });

  test('troopTraining - returns an error if healing unit is not researched', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    setTestBuildingLevel(database, villageId, 'HOSPITAL', 10);
    setTestWoundedTroopAmount(
      database,
      villageId,
      'SWORDSMAN',
      5,
      Date.now() + 60_000,
    );

    const event = createTroopTrainingEventMock({
      villageId,
      buildingId: 'HOSPITAL',
      durationEffectId: 'hospitalTrainingDuration',
      unitId: 'SWORDSMAN',
      amount: 5,
    });

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Unit is not researched']);
  });

  test('troopTraining - returns an error if healing more troops than are wounded', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    setTestBuildingLevel(database, villageId, 'HOSPITAL', 10);
    setTestWoundedTroopAmount(
      database,
      villageId,
      'PHALANX',
      4,
      Date.now() + 60_000,
    );

    const event = createTroopTrainingEventMock({
      villageId,
      buildingId: 'HOSPITAL',
      durationEffectId: 'hospitalTrainingDuration',
      unitId: 'PHALANX',
      amount: 5,
    });

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Not enough wounded troops available']);
  });
});

describe('insert side effects', () => {
  test('troopTraining - should remove wounded troops when healing is queued', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    setTestWoundedTroopAmount(
      database,
      villageId,
      'LEGIONNAIRE',
      10,
      Date.now() + 60_000,
    );

    insertEventsWithSideEffects(database, [
      createTroopTrainingEventMock({
        villageId,
        buildingId: 'HOSPITAL',
        durationEffectId: 'hospitalTrainingDuration',
        unitId: 'LEGIONNAIRE',
        amount: 3,
      }),
    ]);

    const amount = database.selectValue({
      sql: `
        SELECT amount
        FROM wounded_troops
        WHERE
          village_id = $village_id
          AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE');
      `,
      bind: { $village_id: villageId },
      schema: z.number(),
    });

    expect(amount).toBe(7);
  });
});

describe('creation cost', () => {
  test('troopTraining - should return zero cost if free unit training enabled', async () => {
    using database = await prepareTestDatabase();

    setDeveloperSetting(database, 'isFreeUnitTrainingEnabled', true);

    const event = createTroopTrainingEventMock({
      amount: 10,
    });

    expect(getCreationRules(database, event).cost()).toStrictEqual([
      0, 0, 0, 0,
    ]);
  });

  test.each([
    ['BARRACKS', 'GREAT_BARRACKS'],
    ['STABLE', 'GREAT_STABLE'],
  ] as const)(
    'troopTraining - should return tripled cost for %s vs %s',
    async (buildingId, greatBuildingId) => {
      using database = await prepareTestDatabase();

      setDeveloperSetting(database, 'isFreeUnitTrainingEnabled', false);

      const baseEvent = createTroopTrainingEventMock({
        buildingId,
        amount: 10,
      });

      const greatEvent = {
        ...baseEvent,
        buildingId: greatBuildingId,
      } as GameEvent<'troopTraining'>;

      const baseCost = getCreationRules(database, baseEvent).cost();
      const greatCost = getCreationRules(database, greatEvent).cost();

      expect(greatCost).toStrictEqual(baseCost.map((v) => v * 3));
    },
  );
});

describe('event duration', () => {
  test('troopTraining - should return 0 if instant training enabled', async () => {
    using database = await prepareTestDatabase();

    setDeveloperSetting(database, 'isInstantUnitTrainingEnabled', true);

    const event = createTroopTrainingEventMock({
      villageId: getTestVillage(database).id,
      amount: 10,
    });

    expect(getCreationRules(database, event).duration(Date.now())).toBe(0);
  });

  test('troopTraining - should apply effects and return a positive duration', async () => {
    using database = await prepareTestDatabase();

    setDeveloperSetting(database, 'isInstantUnitTrainingEnabled', false);

    const event = createTroopTrainingEventMock({
      villageId: getTestVillage(database).id,
      amount: 10,
    });

    const result = getCreationRules(database, event).duration(Date.now());

    expect(result).toBeGreaterThan(0);
  });

  test('troopTraining - should heal troops in half the normal training duration', async () => {
    using database = await prepareTestDatabase();

    setDeveloperSetting(database, 'isInstantUnitTrainingEnabled', false);

    const { id: villageId } = getTestVillage(database);

    const normalDuration = getCreationRules(
      database,
      createTroopTrainingEventMock({
        villageId,
        buildingId: 'BARRACKS',
        durationEffectId: 'hospitalTrainingDuration',
        unitId: 'LEGIONNAIRE',
      }),
    ).duration(Date.now());

    const healingDuration = getCreationRules(
      database,
      createTroopTrainingEventMock({
        villageId,
        buildingId: 'HOSPITAL',
        durationEffectId: 'hospitalTrainingDuration',
        unitId: 'LEGIONNAIRE',
      }),
    ).duration(Date.now());

    expect(healingDuration).toBe(normalDuration / 2);
  });
});

describe('createEvents', () => {
  test('troopTraining - charges the full batch when it is queued', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId, tileId } = getTestVillage(database);
    const now = Date.now();
    using _clock = vi.spyOn(Date, 'now').mockReturnValue(now);

    setTestBuildingLevel(database, villageId, 'BARRACKS', 1, 19);
    setDeveloperSetting(database, 'isFreeUnitTrainingEnabled', false);

    const args = {
      type: 'troopTraining',
      villageId,
      unitId: 'PHALANX',
      amount: 2,
      buildingId: 'BARRACKS',
      batchId: 'paid-training-batch',
      durationEffectId: 'barracksTrainingDuration',
      startsAt: now + 60_000,
      duration: 1000,
    } as const;
    const [wood, clay, iron, wheat] = getUnitDefinition(
      args.unitId,
    ).baseRecruitmentCost;

    database.exec({
      sql: `
        UPDATE resource_sites
        SET wood = $wood, clay = $clay, iron = $iron, wheat = $wheat,
            updated_at = $now
        WHERE tile_id = $tile_id;
      `,
      bind: {
        $wood: wood * 2 - 1,
        $clay: clay * 2,
        $iron: iron * 2,
        $wheat: wheat * 2,
        $now: now,
        $tile_id: tileId,
      },
    });

    const readBatchStartTimes = () =>
      database.selectObjects({
        sql: `
          SELECT starts_at AS startsAt
          FROM events
          WHERE type = 'troopTraining'
            AND json_extract(meta, '$.batchId') = $batch_id
          ORDER BY starts_at;
        `,
        bind: { $batch_id: args.batchId },
        schema: z.strictObject({ startsAt: z.number() }),
      });

    expect(() => createEvents<'troopTraining'>(database, args)).toThrow(
      'Not enough resources',
    );

    expect(readBatchStartTimes()).toStrictEqual([]);

    expect(
      calculateResourceSiteResourcesAt(database, tileId, now),
    ).toMatchObject({
      currentWood: wood * 2 - 1,
      currentClay: clay * 2,
      currentIron: iron * 2,
      currentWheat: wheat * 2,
    });

    database.exec({
      sql: 'UPDATE resource_sites SET wood = wood + 1 WHERE tile_id = $tile_id;',
      bind: { $tile_id: tileId },
    });

    createEvents<'troopTraining'>(database, args);

    expect(
      database.selectValue({
        sql: 'SELECT updated_at FROM resource_sites WHERE tile_id = $tile_id',
        bind: { $tile_id: tileId },
        schema: z.number(),
      }),
    ).toBe(now);

    expect(readBatchStartTimes()).toStrictEqual([
      { startsAt: args.startsAt },
      { startsAt: args.startsAt + args.duration },
    ]);

    expect(
      calculateResourceSiteResourcesAt(database, tileId, now),
    ).toMatchObject({
      currentWood: 0,
      currentClay: 0,
      currentIron: 0,
      currentWheat: 0,
    });
  });

  test('troopTraining - should complete queued troop count quests when units are queued', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
    const now = 1_234_000;

    vi.useFakeTimers();
    vi.setSystemTime(now);

    setDeveloperSetting(database, 'isFreeUnitTrainingEnabled', true);
    setDeveloperSetting(database, 'isInstantUnitTrainingEnabled', true);

    setTestBuildingLevel(database, villageId, 'BARRACKS', 1, 19);

    const initialQuest = database.selectValue({
      sql: "SELECT completed_at FROM quests WHERE quest_id = 'queuedTroopCount-10';",
      schema: z.number().nullable(),
    })!;

    expect(initialQuest).toBe(null);

    const initialUnitQuest = database.selectValue({
      sql: "SELECT completed_at FROM quests WHERE quest_id = 'queuedTroopCountById-PHALANX-10';",
      schema: z.number().nullable(),
    })!;

    expect(initialUnitQuest).toBe(null);

    createEvents<'troopTraining'>(database, {
      type: 'troopTraining',
      villageId,
      unitId: 'PHALANX',
      amount: 10,
      buildingId: 'BARRACKS',
      batchId: 'queued-quest-test',
      durationEffectId: 'barracksTrainingDuration',
    });

    const completedQuest = database.selectValue({
      sql: "SELECT completed_at FROM quests WHERE quest_id = 'queuedTroopCount-10';",
      schema: z.number().nullable(),
    })!;

    expect(completedQuest).toBe(now);

    const completedUnitQuest = database.selectValue({
      sql: "SELECT completed_at FROM quests WHERE quest_id = 'queuedTroopCountById-PHALANX-10';",
      schema: z.number().nullable(),
    })!;

    expect(completedUnitQuest).toBe(now);

    const otherUnitQuest = database.selectValue({
      sql: "SELECT completed_at FROM quests WHERE quest_id = 'queuedTroopCountById-SWORDSMAN-10';",
      schema: z.number().nullable(),
    })!;

    expect(otherUnitQuest).toBe(null);

    vi.useRealTimers();
  });
});

describe('queue start time', () => {
  test('troopTraining - should return now if no previous events', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    vi.useFakeTimers();

    const now = 1_234_567_890;

    vi.setSystemTime(new Date(now));

    const event = createTroopTrainingEventMock({
      villageId,
    });

    expect(getCreationRules(database, event).startTime()).toBe(now);

    vi.useRealTimers();
  });

  test('troopTraining - should return end of last event in queue', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    const startsAt = 1000;
    const duration = 500;

    insertEvents(database, [
      createTroopTrainingEventMock({
        id: 77_001,
        villageId,
        startsAt,
        duration,
      }),
    ]);

    const newEvent = createTroopTrainingEventMock({
      villageId,
      batchId: 'b2',
    });

    expect(getCreationRules(database, newEvent).startTime()).toBe(1500);
  });
});

describe('troop training event', () => {
  test('should apply new troop upkeep only after training completes', async () => {
    using database = await prepareTestDatabase();

    const tileId = getVillageTileId(database, 1);
    const startsAt = 1_000_000;
    const resolvesAt = startsAt + 3_600_000;

    database.exec({
      sql: `
        DELETE FROM effects
        WHERE effect_id IN (
          SELECT id FROM effect_ids
          WHERE effect IN ('wheatProduction', 'unitWheatConsumption')
        );
      `,
    });

    database.exec({
      sql: `
        INSERT INTO effects (effect_id, value, type_id, scope_id, source_id, tile_id)
        SELECT ei.id, input.value, et.id, es.id, eso.id, $tile_id
        FROM (
          SELECT 'building' AS source, 100 AS value
          UNION ALL SELECT 'troops', 0
        ) input
        JOIN effect_source_ids eso ON eso.source = input.source
        JOIN effect_ids ei ON ei.effect = 'wheatProduction'
        JOIN effect_type_ids et ON et.type = 'base'
        JOIN effect_scope_ids es ON es.scope = 'village';
      `,
      bind: { $tile_id: tileId },
    });

    database.exec({
      sql: `
        UPDATE resource_sites
        SET wheat = 100, updated_at = $starts_at
        WHERE tile_id = $tile_id;
      `,
      bind: { $tile_id: tileId, $starts_at: startsAt },
    });

    troopTrainingEventResolver.resolve(
      database,
      createTroopTrainingEventMock({
        villageId: 1,
        unitId: 'LEGIONNAIRE',
        startsAt,
        duration: 3_600_000,
        resolvesAt,
      }),
      createEvents,
    );

    expect(
      calculateResourceSiteResourcesAt(database, tileId, resolvesAt)
        .currentWheat,
    ).toBe(200);

    expect(
      calculateResourceSiteResourcesAt(database, tileId, resolvesAt + 3_600_000)
        .currentWheat,
    ).toBe(299);
  });

  test('should increase troop count and update wheat consumption', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId, tileId: villageTileId } = getTestVillage(database);
    const unitId = 'LEGIONNAIRE';

    const mockEvent = createTroopTrainingEventMock({
      id: 1,
      startsAt: 1000,
      duration: 100,
      villageId,
      unitId,
      amount: 1,
      batchId: 'batch-1',
      durationEffectId: 'barracksTrainingDuration',
      buildingId: 'BARRACKS',
    });

    troopTrainingEventResolver.resolve(
      database,
      { ...mockEvent, id: 999 },
      createEvents,
    );

    // Verify troops table
    const troop = database.selectValue({
      sql: 'SELECT amount FROM troops WHERE unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id) AND tile_id = $tile_id;',
      bind: { $unit_id: unitId, $tile_id: villageTileId },
      schema: z.number(),
    })!;

    expect(troop).toBeGreaterThanOrEqual(1);

    const wheatEffectId = database.selectValue({
      sql: selectWheatProductionEffectIdQuery,
      schema: z.number(),
    })!;

    // Verify wheat consumption effect
    const effect = database.selectValue({
      sql: `
        SELECT value
        FROM effects
        WHERE tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
          AND effect_id = $effect_id;
      `,
      bind: { $effect_id: wheatEffectId, $village_id: villageId },
      schema: z.number(),
    })!;

    expect(effect).toBeDefined();

    for (let i = 0; i < 9; i += 1) {
      troopTrainingEventResolver.resolve(
        database,
        {
          ...mockEvent,
          id: 1000 + i,
          amount: 9,
          resolvesAt: 1200,
        },
        createEvents,
      );
    }

    expect(
      database.selectValue({
        sql: 'SELECT amount FROM troops WHERE unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id) AND tile_id = $tile_id AND source_tile_id = $tile_id;',
        bind: { $unit_id: unitId, $tile_id: villageTileId },
        schema: z.number(),
      }),
    ).toBe(troop + 9);
  });
});
