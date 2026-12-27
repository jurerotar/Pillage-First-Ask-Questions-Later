import { describe, expect, test } from 'vitest';
import {
  createTestVillage,
  prepareTestDatabase,
} from '@pillage-first/api/testing';
import {
  ANIMAL_CAGE_BASE_DURATION,
  ANIMAL_CAGE_COST,
} from '@pillage-first/game-assets/utils/hunters-lodge';
import { createAnimalCageProductionEventMock } from '@pillage-first/mocks/event';
import { setDeveloperSetting } from '../../../../cache/developer-settings-cache';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';

describe('creation validation', () => {
  test("rejects animal cage production without a Hunter's Lodge", async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = createTestVillage(
      database,
      "Village without a Hunter's Lodge",
    );
    const event = createAnimalCageProductionEventMock({ villageId, amount: 1 });

    expect(
      getCreationRules(database, event).validate(Date.now()),
    ).toStrictEqual(["Hunter's Lodge does not exist"]);
  });
});

describe('creation cost', () => {
  test('animalCageProduction - should return zero cost if free unit training enabled', async () => {
    using database = await prepareTestDatabase();

    setDeveloperSetting(database, 'isFreeUnitTrainingEnabled', true);

    const event = createAnimalCageProductionEventMock({
      amount: 2,
    });

    expect(getCreationRules(database, event).cost()).toStrictEqual([
      0, 0, 0, 0,
    ]);
  });

  test('animalCageProduction - should return cost for the full cage batch', async () => {
    using database = await prepareTestDatabase();

    const event = createAnimalCageProductionEventMock({
      amount: 2,
    });

    expect(getCreationRules(database, event).cost()).toStrictEqual(
      ANIMAL_CAGE_COST.map((cost) => cost * 2),
    );
  });
});

describe('event duration', () => {
  test('animalCageProduction - should return 0 if instant unit training enabled', async () => {
    using database = await prepareTestDatabase();

    setDeveloperSetting(database, 'isInstantUnitTrainingEnabled', true);

    const event = createAnimalCageProductionEventMock({
      amount: 3,
    });

    expect(getCreationRules(database, event).duration(Date.now())).toBe(0);
  });

  test('animalCageProduction - should return per-cage duration based on server speed', async () => {
    using database = await prepareTestDatabase();

    database.exec({
      sql: 'UPDATE servers SET speed = $speed',
      bind: { $speed: 2 },
    });

    const event = createAnimalCageProductionEventMock({
      amount: 3,
    });

    expect(getCreationRules(database, event).duration(Date.now())).toBe(
      ANIMAL_CAGE_BASE_DURATION / 2,
    );
  });
});
