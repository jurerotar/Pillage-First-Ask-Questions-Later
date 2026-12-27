import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  prepareTestDatabase,
  setTestBuildingLevel,
} from '@pillage-first/api/testing';
import {
  TRAPPER_CAGE_BASE_DURATION,
  TRAPPER_CAGE_COST,
} from '@pillage-first/game-assets/utils/trapper';
import {
  createBuildingDestructionEventMock,
  createTrapperCageProductionEventMock,
} from '@pillage-first/mocks/event';
import { setDeveloperSetting } from '../../../../cache/developer-settings-cache';
import {
  getCreationRules,
  getDatabaseChangeCount,
} from '../../../../utils/__tests__/event-resolver-helpers';
import { applyBuildingLevelChange } from '../../../../utils/buildings';
import { createEvents } from '../../../../utils/create-event';
import { buildingDestructionResolver } from '../building-destruction-resolver';
import { trapperCageProductionResolver } from '../trapper-cage-production-resolver';

describe('creation validation', () => {
  test('allows filling the last cage slots at a level one Trapper', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = createTestVillage(database, 'Trapper village');
    setTestBuildingLevel(database, villageId, 'TRAPPER', 1);
    setDeveloperSetting(database, 'isFreeUnitTrainingEnabled', true);
    createEvents<'trapperCageProduction'>(database, {
      type: 'trapperCageProduction',
      batchId: 'queued-cages',
      villageId,
      amount: 8,
    });

    const event = createTrapperCageProductionEventMock({
      villageId,
      amount: 2,
    });

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('rejects one cage over capacity without changing the queue or resources', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = createTestVillage(database, 'Trapper village');
    setTestBuildingLevel(database, villageId, 'TRAPPER', 1);
    const before = getDatabaseChangeCount(database);

    expect(() =>
      createEvents<'trapperCageProduction'>(database, {
        type: 'trapperCageProduction',
        villageId,
        amount: 11,
        batchId: 'excess-cages',
      }),
    ).toThrow('Trapper cage capacity exceeded');
    expect(getDatabaseChangeCount(database)).toBe(before);
  });

  test('rejects trapper cage production without a Trapper', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = createTestVillage(
      database,
      'Village without a Trapper',
    );
    const event = createTrapperCageProductionEventMock({
      villageId,
      amount: 1,
    });

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(['Trapper does not exist']);
  });
});

describe('creation cost', () => {
  test('trapperCageProduction - should return zero cost if free unit training enabled', async () => {
    using database = await prepareTestDatabase();

    setDeveloperSetting(database, 'isFreeUnitTrainingEnabled', true);

    const event = createTrapperCageProductionEventMock({
      amount: 2,
    });

    expect(getCreationRules(database, event).cost()).toStrictEqual([
      0, 0, 0, 0,
    ]);
  });

  test('trapperCageProduction - should return cost for the full cage batch', async () => {
    using database = await prepareTestDatabase();

    const event = createTrapperCageProductionEventMock({
      amount: 2,
    });

    expect(getCreationRules(database, event).cost()).toStrictEqual(
      TRAPPER_CAGE_COST.map((cost) => cost * 2),
    );
  });
});

describe('event duration', () => {
  test('trapperCageProduction - should return 0 if instant unit training enabled', async () => {
    using database = await prepareTestDatabase();

    setDeveloperSetting(database, 'isInstantUnitTrainingEnabled', true);

    const event = createTrapperCageProductionEventMock({
      amount: 3,
    });

    expect(getCreationRules(database, event).duration(Date.now())).toBe(0);
  });

  test('trapperCageProduction - should return per-cage duration based on server speed', async () => {
    using database = await prepareTestDatabase();

    database.exec({
      sql: 'UPDATE servers SET speed = $speed',
      bind: { $speed: 2 },
    });

    const event = createTrapperCageProductionEventMock({
      amount: 3,
    });

    expect(getCreationRules(database, event).duration(Date.now())).toBe(
      TRAPPER_CAGE_BASE_DURATION / 2,
    );
  });
});

test('trapper cage production creates one free cage per event', async () => {
  using database = await prepareTestDatabase();

  setTestBuildingLevel(database, 1, 'TRAPPER', 1);

  trapperCageProductionResolver.resolve(
    database,
    createTrapperCageProductionEventMock({
      id: 1,
      villageId: 1,
      amount: 4,
      startsAt: 1000,
      duration: 1000,
    }),
    createEvents,
  );

  expect(
    database.selectObject({
      sql: 'SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE unit_id IS NULL) AS free FROM trapper_cages WHERE village_id = 1;',
      schema: z.strictObject({ total: z.number(), free: z.number() }),
    }),
  ).toStrictEqual({ total: 1, free: 1 });
});

test('downgrading a Trapper removes only cages above the new capacity', async () => {
  using database = await prepareTestDatabase();

  setTestBuildingLevel(database, 1, 'TRAPPER', 2);

  database.exec({
    sql: 'INSERT INTO trapper_cages (village_id) SELECT 1 FROM tiles LIMIT 15',
  });

  applyBuildingLevelChange(database, {
    villageId: 1,
    buildingId: 'TRAPPER',
    buildingFieldId: 20,
    previousLevel: 2,
    level: 1,
    resolvesAt: Date.now(),
  });

  expect(
    database.selectValue({
      sql: 'SELECT COUNT(*) FROM trapper_cages WHERE village_id = 1',
      schema: z.number(),
    }),
  ).toBe(10);
});

test('demolishing a Trapper removes its cages', async () => {
  using database = await prepareTestDatabase();

  setTestBuildingLevel(database, 1, 'TRAPPER', 1);
  database.exec({ sql: 'INSERT INTO trapper_cages (village_id) VALUES (1)' });

  buildingDestructionResolver.resolve(
    database,
    createBuildingDestructionEventMock({
      villageId: 1,
      buildingId: 'TRAPPER',
      buildingFieldId: 20,
      previousLevel: 1,
    }),
    createEvents,
  );

  expect(
    database.selectValue({
      sql: 'SELECT COUNT(*) FROM trapper_cages WHERE village_id = 1',
      schema: z.number(),
    }),
  ).toBe(0);
});

test('queued cage production cannot exceed the reduced Trapper capacity', async () => {
  using database = await prepareTestDatabase();

  setTestBuildingLevel(database, 1, 'TRAPPER', 1);
  database.exec({
    sql: 'INSERT INTO trapper_cages (village_id) SELECT 1 FROM tiles LIMIT 10',
  });

  const before = getDatabaseChangeCount(database);

  trapperCageProductionResolver.resolve(
    database,
    createTrapperCageProductionEventMock({ villageId: 1 }),
    createEvents,
  );

  expect(getDatabaseChangeCount(database)).toBe(before);
});
