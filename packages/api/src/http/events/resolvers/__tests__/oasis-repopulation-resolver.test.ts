import { expect, test } from 'vitest';
import { z } from 'zod';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type { Server } from '@pillage-first/types/models/server';
import {
  getTestVillage,
  prepareTestDatabase,
  setTestServerConfiguration,
} from '../../../../db/testing';
import { createEvents } from '../../../../utils/create-event';
import {
  applyOasisOccupation,
  scheduleOasisRepopulationIfEligible,
} from '../../../../utils/oasis';
import { resolveEvent } from '../../resolve-event';

const verifyOasisRepopulation = async (
  speed: Server['configuration']['speed'],
) => {
  using db = await prepareTestDatabase();

  setTestServerConfiguration(db, { speed });

  const tile = db.selectValue({
    sql: 'SELECT tile_id FROM oasis WHERE village_id IS NULL LIMIT 1',
    schema: z.number(),
  })!;

  const bind = { $tile: tile };

  const amounts = () =>
    db.selectValues({
      sql: 'SELECT amount FROM troops WHERE tile_id = $tile ORDER BY unit_id',
      bind,
      schema: z.number(),
    });

  const events = () =>
    db.selectObjects({
      sql: `
          SELECT id, duration, starts_at
          FROM events
          WHERE type = 'oasisRepopulation' AND meta ->> '$.oasisTileId' = $tile
        `,
      bind,
      schema: z.object({
        id: z.number(),
        starts_at: z.number(),
        duration: z.number(),
      }),
    });

  const startsAt = Date.now() - 10_000;
  const schedule = () =>
    scheduleOasisRepopulationIfEligible(
      createEvents,
      db,
      tile,
      startsAt,
      'clear',
    );

  const counts = () =>
    db.selectValues({
      sql: 'SELECT clear_count FROM oasis_clear_counts WHERE tile_id = $tile',
      bind,
      schema: z.number(),
    });

  const initialCounts = counts();
  const baseline = amounts();

  expect(initialCounts).toEqual([]);
  expect(baseline.length).toBeGreaterThan(1);

  for (let count = 1; count <= 4; count++) {
    db.exec({
      sql: 'DELETE FROM troops WHERE id = (SELECT id FROM troops WHERE tile_id = $tile LIMIT 1)',
      bind,
    });

    schedule();

    const afterPartialClear = events();

    expect(afterPartialClear).toHaveLength(0);

    db.exec({ sql: 'DELETE FROM troops WHERE tile_id = $tile', bind });

    const beforeScheduling = events();

    expect(beforeScheduling).toHaveLength(0);

    schedule();
    scheduleOasisRepopulationIfEligible(
      createEvents,
      db,
      tile,
      startsAt + 1000,
      'clear',
    );

    const clearCounts = counts();
    const pending = events();

    expect(clearCounts).toEqual([count]);
    expect(pending).toHaveLength(1);
    expect(pending[0].starts_at).toBe(startsAt);
    expect(pending[0].duration).toBe(43_200_000 / speed);

    resolveEvent(db, pending[0].id);
    const repopulated = amounts();

    expect(repopulated).toEqual(
      baseline.map((amount) => Math.round(amount * (1 + 0.1 * count ** 0.8))),
    );
  }

  db.exec({ sql: 'DELETE FROM troops WHERE tile_id = $tile', bind });

  schedule();

  const village = getTestVillage(db);

  applyOasisOccupation(db, village.id, tile, Date.now(), {
    playerId: PLAYER_ID,
    originTileId: village.tileId,
    ownerTileId: null,
  });

  const afterOccupation = events();

  expect(afterOccupation).toHaveLength(0);
};

test('only full clears schedule growth from the original baseline at 1x speed', async () => {
  await verifyOasisRepopulation(1);
});

test('only full clears schedule growth from the original baseline at 5x speed', async () => {
  await verifyOasisRepopulation(5);
});

test('abandonment restores the original population without counting a clear', async () => {
  using db = await prepareTestDatabase();

  const tile = db.selectValue({
    sql: 'SELECT tile_id FROM oasis WHERE village_id IS NULL LIMIT 1',
    schema: z.number(),
  })!;

  const bind = { $tile: tile };

  const getAnimals = () =>
    db.selectObjects({
      sql: 'SELECT unit_id, amount FROM troops WHERE tile_id = $tile ORDER BY unit_id',
      bind,
      schema: z.object({ unit_id: z.number(), amount: z.number() }),
    });

  const baseline = getAnimals();

  db.exec({
    sql: 'DELETE FROM troops WHERE tile_id = $tile',
    bind,
  });

  scheduleOasisRepopulationIfEligible(
    createEvents,
    db,
    tile,
    Date.now(),
    'abandonment',
  );

  const eventId = db.selectValue({
    sql: `
      SELECT id FROM events
      WHERE type = 'oasisRepopulation' AND meta ->> '$.oasisTileId' = $tile
    `,
    bind,
    schema: z.number(),
  })!;

  resolveEvent(db, eventId);

  const animals = getAnimals();

  const counts = db.selectValues({
    sql: 'SELECT clear_count FROM oasis_clear_counts WHERE tile_id = $tile',
    bind,
    schema: z.number(),
  });

  expect(animals).toEqual(baseline);
  expect(counts).toEqual([]);
});

test('oases without a positive bonus cannot schedule or receive animals', async () => {
  using db = await prepareTestDatabase();

  const tile = db.selectValue({
    sql: 'SELECT tile_id FROM oasis WHERE village_id IS NULL LIMIT 1',
    schema: z.number(),
  })!;

  const bind = { $tile: tile };

  db.exec({ sql: 'DELETE FROM troops WHERE tile_id = $tile', bind });

  db.exec({ sql: 'UPDATE oasis SET bonus = 0 WHERE tile_id = $tile', bind });

  scheduleOasisRepopulationIfEligible(
    createEvents,
    db,
    tile,
    Date.now(),
    'clear',
  );

  const pending = db.selectValues({
    sql: `
      SELECT id FROM events
      WHERE type = 'oasisRepopulation' AND meta ->> '$.oasisTileId' = $tile
    `,
    bind,
    schema: z.number(),
  });

  const counts = db.selectValues({
    sql: 'SELECT clear_count FROM oasis_clear_counts WHERE tile_id = $tile',
    bind,
    schema: z.number(),
  });

  expect(pending).toEqual([]);
  expect(counts).toEqual([]);

  createEvents<'oasisRepopulation'>(db, {
    type: 'oasisRepopulation',
    villageId: null,
    oasisTileId: tile,
  });

  const eventId = db.selectValue({
    sql: `
      SELECT id FROM events
      WHERE type = 'oasisRepopulation' AND meta ->> '$.oasisTileId' = $tile
    `,
    bind,
    schema: z.number(),
  })!;

  resolveEvent(db, eventId);

  const animals = db.selectValues({
    sql: 'SELECT amount FROM troops WHERE tile_id = $tile',
    bind,
    schema: z.number(),
  });

  expect(animals).toEqual([]);
});
