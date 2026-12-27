import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import {
  calculateHeroLevel,
  calculateHeroRevivalCost,
  calculateHeroRevivalTime,
} from '@pillage-first/game-assets/utils/hero';
import { createHeroRevivalEventMock } from '@pillage-first/mocks/event';
import { playableTribeSchema } from '@pillage-first/types/models/tribe';
import { setDeveloperSetting } from '../../../../cache/developer-settings-cache';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { heroRevivalResolver } from '../hero-revival-resolver';

describe('creation validation', () => {
  test('rejects a second revival while the first is in progress', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    database.exec({ sql: 'UPDATE heroes SET health = 0' });
    setDeveloperSetting(database, 'isFreeHeroReviveEnabled', true);

    const revive = () => {
      return createEvents(database, { type: 'heroRevival', villageId });
    };

    revive();

    expect(revive).toThrow('Hero is already being revived');
  });

  test.each([
    [100, ['Hero is already alive']],
    [0, []],
  ] as const)(
    'validates revival at %i health',
    async (health, expectedErrors) => {
      using database = await prepareTestDatabase();

      const { id: villageId } = getTestVillage(database);
      database.exec({
        sql: 'UPDATE heroes SET health = $health WHERE player_id = $player_id',
        bind: { $health: health, $player_id: PLAYER_ID },
      });

      const event = createHeroRevivalEventMock({ villageId });

      expect(
        getCreationRules(database, event).validate(Date.now()),
      ).toStrictEqual(expectedErrors);
    },
  );
});

describe('creation cost', () => {
  test('heroRevival - should return correct cost', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    const { experience, tribe } = database.selectObject({
      sql: `
        SELECT h.experience, ti.tribe
        FROM
          heroes h
            JOIN players p ON h.player_id = p.id
            JOIN tribe_ids ti ON p.tribe_id = ti.id
        WHERE
          h.player_id = $player_id;
      `,
      bind: { $player_id: PLAYER_ID },
      schema: z.strictObject({
        experience: z.number(),
        tribe: playableTribeSchema,
      }),
    })!;

    const { level } = calculateHeroLevel(experience);
    const expectedCost = calculateHeroRevivalCost(tribe, level);

    const result = getCreationRules(
      database,
      createHeroRevivalEventMock({
        villageId,
      }),
    ).cost();

    expect(result).toStrictEqual(expectedCost);
  });

  test('heroRevival - should return zero cost if free hero revival enabled', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    setDeveloperSetting(database, 'isFreeHeroReviveEnabled', true);

    const result = getCreationRules(
      database,
      createHeroRevivalEventMock({
        villageId,
      }),
    ).cost();

    expect(result).toStrictEqual([0, 0, 0, 0]);
  });
});

describe('event duration', () => {
  test('heroRevival - should apply server speed and return correct duration', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    const { experience, speed } = database.selectObject({
      sql: `
        SELECT h.experience, s.speed
        FROM
          heroes h
            JOIN servers s ON 1 = 1
        WHERE
          h.player_id = $player_id;
      `,
      bind: { $player_id: PLAYER_ID },
      schema: z.strictObject({
        experience: z.number(),
        speed: z.number(),
      }),
    })!;

    const { level } = calculateHeroLevel(experience);
    const expectedDuration = calculateHeroRevivalTime(level) / speed;

    const result = getCreationRules(
      database,
      createHeroRevivalEventMock({
        villageId,
      }),
    ).duration(Date.now());

    expect(result).toBe(expectedDuration);
  });

  test('heroRevival - should return zero duration if instant hero revival enabled', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    setDeveloperSetting(database, 'isInstantHeroReviveEnabled', true);

    const result = getCreationRules(
      database,
      createHeroRevivalEventMock({
        villageId,
      }),
    ).duration(Date.now());

    expect(result).toBe(0);
  });
});

describe('resolve', () => {
  const reviveHero = async (mode: 'shared' | 'iron') => {
    using database = await prepareTestDatabase();

    database.exec({
      sql: 'UPDATE heroes SET health = 0, resource_to_produce = $resource WHERE player_id = $player_id',
      bind: { $resource: mode, $player_id: PLAYER_ID },
    });

    database.exec({
      sql: 'UPDATE hero_selectable_attributes SET resource_production = 3 WHERE hero_id = (SELECT id FROM heroes WHERE player_id = $player_id)',
      bind: { $player_id: PLAYER_ID },
    });

    database.exec({
      sql: "DELETE FROM effects WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero') AND tile_id = (SELECT v.tile_id FROM heroes h JOIN villages v ON v.id = h.village_id LIMIT 1);",
    });

    heroRevivalResolver.resolve(
      database,
      createHeroRevivalEventMock({
        id: 1,
        startsAt: 1000,
        duration: 1000,
        villageId: 1,
      }),
      createEvents,
    );

    const { health, villageId } = database.selectObject({
      sql: 'SELECT health, village_id AS villageId FROM heroes LIMIT 1;',
      schema: z.strictObject({ health: z.number(), villageId: z.number() }),
    })!;

    const effects = database.selectValues({
      sql: `
        SELECT ei.effect FROM effects e JOIN effect_ids ei ON e.effect_id = ei.id
        WHERE e.tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero')
          AND e.value > 0
        ORDER BY ei.effect
      `,
      bind: { $village_id: villageId },
      schema: z.string(),
    });

    return { health, effects };
  };

  test('restores health and shared production on revival', async () => {
    const { health, effects } = await reviveHero('shared');

    expect(health).toBe(100);
    expect(effects).toEqual([
      'clayProduction',
      'ironProduction',
      'wheatProduction',
      'woodProduction',
    ]);
  });

  test('restores only iron production when the hero was assigned to iron', async () => {
    const { effects } = await reviveHero('iron');

    expect(effects).toEqual(['ironProduction']);
  });
});
