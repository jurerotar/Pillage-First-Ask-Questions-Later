import { z } from 'zod';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import {
  calculateAdventurePointsEarnedBetween,
  calculateNextAdventurePointIncreaseAt,
  getAdventureDuration,
} from '@pillage-first/game-assets/utils/adventures';
import { heroSchema } from '@pillage-first/types/models/hero';
import { heroAdventuresSchema } from '@pillage-first/types/models/hero-adventures';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { getServer } from '../cache/server-cache';
import { numberSchema } from './zod/primitive-schemas';

export const calculateAdventureDuration = (
  database: DbFacade,
  isReturningFromAdventure: boolean,
): number => {
  const {
    seed,
    configuration: { speed },
  } = getServer(database);

  const completed = database.selectValue({
    sql: `
      SELECT ha.completed
      FROM hero_adventures ha
      JOIN heroes h ON ha.hero_id = h.id
      WHERE h.player_id = $player_id
    `,
    bind: {
      $player_id: PLAYER_ID,
    },
    schema: heroAdventuresSchema.shape.completed,
  })!;

  // The return trip uses the same adventure index as the outbound trip.
  const adventureIndex = isReturningFromAdventure ? completed - 1 : completed;

  return getAdventureDuration(seed, adventureIndex, speed);
};

const heroAdventureStateSchema = z.strictObject({
  available: heroAdventuresSchema.shape.available,
  completed: heroAdventuresSchema.shape.completed,
  lastUpdatedAt: numberSchema,
});

const getHeroAdventureStateAt = (
  database: DbFacade,
  heroId: number,
  timestamp: number,
) => {
  const state = database.selectObject({
    sql: `
      SELECT
        available,
        completed,
        last_updated_at AS lastUpdatedAt
      FROM hero_adventures
      WHERE hero_id = $hero_id
    `,
    bind: {
      $hero_id: heroId,
    },
    schema: heroAdventureStateSchema,
  })!;

  const {
    createdAt,
    configuration: { speed },
  } = getServer(database);

  const earnedSinceLastUpdate = calculateAdventurePointsEarnedBetween(
    createdAt,
    speed,
    state.lastUpdatedAt,
    timestamp,
  );

  return {
    completed: state.completed,
    available: state.available + earnedSinceLastUpdate,
    nextAvailableAt: calculateNextAdventurePointIncreaseAt(
      createdAt,
      speed,
      timestamp,
    ),
  };
};

export const getPlayerHeroAdventureStateAt = (
  database: DbFacade,
  timestamp: number,
  playerId: number,
) => {
  const heroId = database.selectValue({
    sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
    bind: {
      $player_id: playerId,
    },
    schema: heroSchema.shape.id,
  })!;

  return getHeroAdventureStateAt(database, heroId, timestamp);
};

export const materializeHeroAdventurePointsAt = (
  database: DbFacade,
  heroId: number,
  timestamp: number,
) => {
  const state = getHeroAdventureStateAt(database, heroId, timestamp);

  database.exec({
    sql: `
      UPDATE hero_adventures
      SET
        available = $available,
        last_updated_at = $last_updated_at
      WHERE
        hero_id = $hero_id
    `,
    bind: {
      $hero_id: heroId,
      $available: state.available,
      $last_updated_at: timestamp,
    },
  });

  return state;
};
