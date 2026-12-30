import { expect, test } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
  prepareTestOasisWithAnimals,
  setTestIdleTroops,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { ANIMAL_CAGE_ITEM_ID } from '@pillage-first/game-assets/utils/hunters-lodge';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { createEvents } from '../../../../utils/create-event';
import { createControllerArgs } from '../../../controllers/__tests__/utils/controller-args';
import {
  getReport,
  getReports,
  getUnreadReportCount,
} from '../../../controllers/report-controllers';
import { resolveEvent } from '../../resolve-event';
import { getRepopulationCount, resolveMission } from './troop-movement-helpers';

const sendHeroWithCages = (
  database: DbFacade,
  targetTileId: number,
  amount: number,
) => {
  const { id: villageId, tileId: originTileId } = getTestVillage(database);
  const route = { villageId, originTileId, targetTileId };

  setTestIdleTroops(database, 'HERO', 1, originTileId);

  database.exec({
    sql: `
      INSERT OR REPLACE INTO hero_equipped_items (hero_id, slot, item_id, amount)
      SELECT id, 'consumable', $item, $amount FROM heroes WHERE player_id = $player
    `,
    bind: { $item: ANIMAL_CAGE_ITEM_ID, $player: PLAYER_ID, $amount: amount },
  });

  const type = 'troopMovementAnimalCapture';

  createEvents<typeof type>(database, { ...route, type, troops: { HERO: 1 } });
};

test('captures one of each animal in turn and records the catches for quests', async () => {
  using database = await prepareTestDatabase();

  const targetTileId = prepareTestOasisWithAnimals(database, 'RAT', 10);

  setTestIdleTroops(database, 'SPIDER', 1, targetTileId);
  setTestIdleTroops(database, 'WOLF', 5, targetTileId);
  sendHeroWithCages(database, targetTileId, 6);

  const returning = resolveMission(database, 'troopMovementAnimalCapture');

  expect(returning.troops).toEqual({ HERO: 1, RAT: 3, SPIDER: 1, WOLF: 2 });

  const remaining = database.selectObjects({
    sql: `
      SELECT u.unit, t.amount FROM troops t
      JOIN unit_ids u ON u.id = t.unit_id
      WHERE t.tile_id = $tile ORDER BY u.unit
    `,
    bind: { $tile: targetTileId },
    schema: z.object({ unit: z.string(), amount: z.number() }),
  });

  expect(remaining).toEqual([
    { unit: 'RAT', amount: 7 },
    { unit: 'WOLF', amount: 3 },
  ]);

  const cages = database.selectValue({
    sql: 'SELECT COUNT(*) FROM hero_equipped_items WHERE item_id = $item',
    bind: { $item: ANIMAL_CAGE_ITEM_ID },
    schema: z.number(),
  });

  expect(cages).toBe(0);
  expect(getRepopulationCount(database, targetTileId)).toBe(0);

  const completedAt = database.selectValue({
    sql: "SELECT completed_at FROM quests WHERE player_id = $player AND quest_id = 'captureAnimalCountById-RAT-3'",
    bind: { $player: PLAYER_ID },
    schema: z.number().nullable(),
  });

  expect(completedAt).toBe(returning.startsAt);
});

test('reports the catch at the oasis and the animal reinforcements on arrival', async () => {
  using database = await prepareTestDatabase();

  const { tileId: home, id: villageId } = getTestVillage(database);
  const oasis = prepareTestOasisWithAnimals(database, 'RAT', 2);
  setTestIdleTroops(database, 'SPIDER', 1, oasis);
  sendHeroWithCages(database, oasis, 5);

  const units = [
    { unitId: 'RAT', amount: 2 },
    { unitId: 'SPIDER', amount: 1 },
  ];
  const listReports = () =>
    getReports(database, createControllerArgs<'/reports'>({}));
  const unreadCount = () =>
    getUnreadReportCount(
      database,
      createControllerArgs<'/reports/unread-count'>({}),
    );
  const details = (reportId: number) =>
    getReport(
      database,
      createControllerArgs<'/reports/:reportId'>({ path: { reportId } }),
    );

  const returning = resolveMission(database, 'troopMovementAnimalCapture');
  const reports = listReports();

  expect(reports).toHaveLength(1);
  expect(unreadCount()).toBe(1);

  const [capture] = reports;
  expect(capture).toMatchObject({
    type: 'huntingParty',
    timestamp: returning.startsAt,
    villageId,
  });

  resolveEvent(database, returning.id, null);

  const stationed = database.selectObjects({
    sql: `
      SELECT u.unit, t.amount, t.source_tile_id AS source
      FROM troops t JOIN unit_ids u ON u.id = t.unit_id
      WHERE t.tile_id = $home AND u.unit IN ('HERO', 'RAT', 'SPIDER')
      ORDER BY u.unit
    `,
    bind: { $home: home },
    schema: z.object({ unit: z.string(), amount: z.int(), source: z.int() }),
  });

  expect(stationed).toEqual([
    { unit: 'HERO', amount: 1, source: home },
    { unit: 'RAT', amount: 2, source: oasis },
    { unit: 'SPIDER', amount: 1, source: oasis },
  ]);

  const afterReturn = listReports();
  expect(afterReturn).toHaveLength(2);
  expect(unreadCount()).toBe(2);

  expect(details(capture.id)).toMatchObject({
    summary: capture.summary,
    units,
  });
  expect(unreadCount()).toBe(1);

  const arrival = afterReturn.find(({ type }) => type === 'movement')!;
  expect(arrival).toMatchObject({
    timestamp: returning.resolvesAt,
    summary: {
      movementType: 'reinforcement',
      originName: 'Oasis',
      originPlayerSlug: null,
    },
  });
  expect(details(arrival.id)).toMatchObject({
    summary: arrival.summary,
    movement: {
      tribe: 'nature',
      originTileId: oasis,
      targetTileId: home,
      units,
    },
  });
  expect(unreadCount()).toBe(0);
});

test('the hero keeps all cages when the oasis is occupied before arrival', async () => {
  using database = await prepareTestDatabase();

  const targetTileId = prepareTestOasisWithAnimals(database, 'RAT', 2);

  sendHeroWithCages(database, targetTileId, 3);

  database.exec({
    sql: 'UPDATE oasis SET village_id = $village WHERE tile_id = $tile',
    bind: { $village: getTestVillage(database).id, $tile: targetTileId },
  });

  const returning = resolveMission(database, 'troopMovementAnimalCapture');

  expect(returning.troops).toEqual({ HERO: 1 });
  resolveEvent(database, returning.id, null);
  expect(getReports(database, createControllerArgs<'/reports'>({}))).toEqual(
    [],
  );

  const cages = database.selectValue({
    sql: 'SELECT amount FROM hero_equipped_items WHERE item_id = $item',
    bind: { $item: ANIMAL_CAGE_ITEM_ID },
    schema: z.number(),
  });

  expect(cages).toBe(3);
});

test('the hero returns alone if the cages are no longer equipped on arrival', async () => {
  using database = await prepareTestDatabase();

  const targetTileId = prepareTestOasisWithAnimals(database, 'RAT', 2);

  sendHeroWithCages(database, targetTileId, 3);

  database.exec({
    sql: 'DELETE FROM hero_equipped_items WHERE item_id = $item',
    bind: { $item: ANIMAL_CAGE_ITEM_ID },
  });

  const returning = resolveMission(database, 'troopMovementAnimalCapture');

  expect(returning.troops).toEqual({ HERO: 1 });
  resolveEvent(database, returning.id, null);
  expect(getReports(database, createControllerArgs<'/reports'>({}))).toEqual(
    [],
  );

  const animals = database.selectValue({
    sql: 'SELECT amount FROM troops WHERE tile_id = $tile AND source_tile_id = $tile',
    bind: { $tile: targetTileId },
    schema: z.number(),
  });

  expect(animals).toBe(2);
});

test('the hero returns with animals and consumes only the cages used', async () => {
  using database = await prepareTestDatabase();

  const targetTileId = prepareTestOasisWithAnimals(database, 'RAT', 2);

  sendHeroWithCages(database, targetTileId, 3);

  expect(resolveMission(database, 'troopMovementAnimalCapture').troops).toEqual(
    {
      HERO: 1,
      RAT: 2,
    },
  );

  expect(
    database.selectValue({
      sql: 'SELECT amount FROM hero_equipped_items WHERE item_id = $item',
      bind: { $item: ANIMAL_CAGE_ITEM_ID },
      schema: z.number(),
    }),
  ).toBe(1);

  expect(getRepopulationCount(database, targetTileId)).toBe(1);
});

test('rejects animal capture without a hero', async () => {
  using database = await prepareTestDatabase();

  const { id: villageId, tileId: originTileId } = getTestVillage(database);
  const targetTileId = prepareTestOasisWithAnimals(database, 'RAT', 1);

  setTestIdleTroops(database, 'LEGIONNAIRE', 1, originTileId);

  expect(() =>
    createEvents<'troopMovementAnimalCapture'>(database, {
      villageId,
      originTileId,
      targetTileId,
      type: 'troopMovementAnimalCapture',
      troops: { LEGIONNAIRE: 1 },
    }),
  ).toThrow('Only the hero can capture animals');
});
