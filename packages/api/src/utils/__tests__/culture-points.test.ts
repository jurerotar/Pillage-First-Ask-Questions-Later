import { expect, test } from 'vitest';
import { z } from 'zod';
import { prepareTestDatabase } from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { createTroopMovementFindNewVillageEventMock } from '@pillage-first/mocks/event';
import { villageSchema } from '@pillage-first/types/models/village';
import {
  addPlayerCulturePoints,
  calculatePlayerCulturePointsProduction,
  getPlayerCulturePointsRequirementContext,
  updatePlayerCulturePointsAt,
} from '../culture-points';
import { insertEvents } from '../insert-events';

test('new worlds seed and accrue culture points only for PLAYER_ID', async () => {
  const database = await prepareTestDatabase();

  const createdAt = database.selectValue({
    sql: 'SELECT created_at FROM servers;',
    schema: z.number(),
  })!;

  const selectPoints = () =>
    database.selectObjects({
      sql: 'SELECT player_id, culture_points, culture_points_updated_at FROM culture_points;',
      schema: z.strictObject({
        player_id: z.number(),
        culture_points: z.number(),
        culture_points_updated_at: z.number(),
      }),
    });

  expect(selectPoints()).toStrictEqual([
    {
      player_id: PLAYER_ID,
      culture_points: 500,
      culture_points_updated_at: createdAt,
    },
  ]);

  const timestamp = createdAt + 24 * 60 * 60 * 1000;
  const production = calculatePlayerCulturePointsProduction(database);

  expect(production).toBeGreaterThan(0);

  expect(updatePlayerCulturePointsAt(database, timestamp)).toBe(
    production + 500,
  );

  addPlayerCulturePoints(database, 500, timestamp);

  expect(selectPoints()).toStrictEqual([
    {
      player_id: PLAYER_ID,
      culture_points: production + 1000,
      culture_points_updated_at: timestamp,
    },
  ]);

  expect(
    updatePlayerCulturePointsAt(database, timestamp + 1000, 2),
  ).toBeUndefined();

  addPlayerCulturePoints(database, 500, timestamp + 1000, 2);

  expect(updatePlayerCulturePointsAt(database, timestamp - 1000)).toBe(
    production + 1000,
  );

  expect(selectPoints()).toStrictEqual([
    {
      player_id: PLAYER_ID,
      culture_points: production + 1000,
      culture_points_updated_at: timestamp,
    },
  ]);
});

test('another player’s founding missions do not reserve the player’s capacity', async () => {
  using database = await prepareTestDatabase();

  const otherVillageId = database.selectValue({
    sql: 'SELECT id FROM villages WHERE player_id != $player_id LIMIT 1;',
    bind: { $player_id: PLAYER_ID },
    schema: villageSchema.shape.id,
  })!;

  const initialContext = getPlayerCulturePointsRequirementContext(database);

  insertEvents(database, [
    createTroopMovementFindNewVillageEventMock({ villageId: otherVillageId }),
  ]);

  expect(getPlayerCulturePointsRequirementContext(database)).toStrictEqual(
    initialContext,
  );
});
