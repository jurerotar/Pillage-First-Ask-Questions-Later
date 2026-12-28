import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
} from '@pillage-first/api/testing';
import { createTroopMovementReturnEventMock } from '@pillage-first/mocks/event';
import { insertEffectByEffectNameQuery } from '../../../../queries/effect-queries';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { getTileIdByCoordinates } from './troop-movement-helpers';

describe('creation validation', () => {
  test('return troop movements - returns no validation errors by default', async () => {
    using database = await prepareTestDatabase();

    expect(
      getCreationRules(
        database,
        createTroopMovementReturnEventMock({
          targetTileId: getTileIdByCoordinates(database, { x: 1, y: 1 }),
          originalMovementType: 'troopMovementReturnReinforcements',
          troops: { LEGIONNAIRE: 1 },
        }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });
});

test('recalled reinforcements benefit from the home Tournament Square beyond 20 fields', async () => {
  using database = await prepareTestDatabase();

  const { id: villageId, tileId } = getTestVillage(database);
  const originTileId = database.selectValue({
    sql: `
      SELECT t.id FROM tiles t
      JOIN tiles home ON home.id = $tile_id
      WHERE ABS(t.x - home.x) = 21 AND t.y = home.y
      LIMIT 1
    `,
    bind: { $tile_id: tileId },
    schema: z.number(),
  })!;

  const event = createTroopMovementReturnEventMock({
    villageId,
    originTileId,
    targetTileId: tileId,
    originalMovementType: 'troopMovementReturnReinforcements',
    troops: { LEGIONNAIRE: 1 },
  });

  const duration = getCreationRules(database, event).duration(Date.now());

  database.exec({
    sql: insertEffectByEffectNameQuery,
    bind: {
      $effect_name: 'unitSpeedAfter20Fields',
      $value: 2,
      $type: 'bonus',
      $scope: 'village',
      $source: 'building',
      $tile_id: tileId,
      $source_specifier: 20,
    },
  });

  expect(getCreationRules(database, event).duration(Date.now())).toBeCloseTo(
    (duration / 21) * 20.5,
  );
});

describe('queue start time', () => {
  test('returnTroopMovement - should return now for manually triggered return', async () => {
    using database = await prepareTestDatabase();

    vi.useFakeTimers();

    const now = 5000;

    vi.setSystemTime(new Date(now));

    const event = createTroopMovementReturnEventMock({
      originalMovementType: 'troopMovementReturnReinforcements',
      startsAt: 2000,
      duration: 1000,
    });

    expect(getCreationRules(database, event).startTime()).toBe(now);

    vi.useRealTimers();
  });

  test('returnTroopMovement - uses the supplied start time for an automatic return', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId, tileId } = getTestVillage(database);
    const startsAt = 3000;

    createEvents<'troopMovementReturn'>(database, {
      type: 'troopMovementReturn',
      villageId,
      startsAt,
      duration: 1000,
      originTileId: tileId,
      targetTileId: tileId,
      troops: {},
      originalMovementType: 'troopMovementAttack',
    });

    expect(
      database.selectValue({
        sql: `
          SELECT starts_at
          FROM events
          WHERE type = 'troopMovementReturn'
          ORDER BY id DESC
          LIMIT 1;
        `,
        schema: z.number(),
      }),
    ).toBe(startsAt);
  });
});
