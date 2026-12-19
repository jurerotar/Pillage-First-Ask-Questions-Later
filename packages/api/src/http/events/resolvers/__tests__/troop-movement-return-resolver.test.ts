import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
} from '@pillage-first/api/testing';
import { createGameEventMock } from '@pillage-first/mocks/event';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { getTileIdByCoordinates } from './troop-movement-helpers';

describe('creation validation', () => {
  test('return troop movements - returns no validation errors by default', async () => {
    using database = await prepareTestDatabase();

    expect(
      getCreationRules(
        database,
        createGameEventMock('troopMovementReturn', {
          targetTileId: getTileIdByCoordinates(database, { x: 1, y: 1 }),
          originalMovementType: 'troopMovementReturnReinforcements',
          troops: [
            { unitId: 'LEGIONNAIRE', amount: 1, tileId: 1, sourceTileId: 1 },
          ],
        }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });
});

describe('queue start time', () => {
  test('returnTroopMovement - should return now for manually triggered return', async () => {
    using database = await prepareTestDatabase();

    vi.useFakeTimers();

    const now = 5000;

    vi.setSystemTime(new Date(now));

    const event = createGameEventMock('troopMovementReturn', {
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
      troops: [],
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
