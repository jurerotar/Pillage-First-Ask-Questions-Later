import { expect, test } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  getTestVillage,
  prepareTestDatabase,
  setTestBuildingLevel,
  setTestIdleTroops,
} from '@pillage-first/api/testing';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { createEvents } from '../../../../utils/create-event';
import { resolveEvent } from '../../resolve-event';
import {
  getReturnEvent,
  getTroopWheatProductionEffectValue,
  prepareOasisMovement,
  resolveMission,
  setTroopWheatProductionEffectValue,
} from './troop-movement-helpers';

test('scouts return without loot', async () => {
  using database = await prepareTestDatabase();

  const route = prepareOasisMovement(database);

  setTestIdleTroops(database, 'ROMAN_SCOUT', 1, route.originTileId);

  const type = 'troopMovementScouting';

  createEvents<typeof type>(database, {
    ...route,
    type,
    troops: { ROMAN_SCOUT: 1 },
    scoutingTarget: 'resources',
  });

  expect(resolveMission(database, type).troops).toEqual({
    ROMAN_SCOUT: 1,
  });
});

test('scouts return without a report if the village disappears before arrival', async () => {
  using database = await prepareTestDatabase();

  const { id: villageId, tileId: originTileId } = getTestVillage(database);
  const target = createTestVillage(database, 'Vanishing village');

  setTestIdleTroops(database, 'ROMAN_SCOUT', 3, originTileId);

  createEvents<'troopMovementScouting'>(database, {
    type: 'troopMovementScouting',
    villageId,
    originTileId,
    targetTileId: target.tileId,
    troops: { ROMAN_SCOUT: 3 },
    scoutingTarget: 'resources',
  });

  database.exec({
    sql: 'DELETE FROM villages WHERE id = $id',
    bind: { $id: target.id },
  });

  const returning = resolveMission(database, 'troopMovementScouting');

  expect(returning.troops).toEqual({ ROMAN_SCOUT: 3 });
  expect(returning.targetTileId).toBe(originTileId);

  const reports = database.selectValue({
    sql: 'SELECT COUNT(*) FROM scouting_reports',
    schema: z.number(),
  });

  expect(reports).toBe(0);
});

test('scouting an occupied oasis notifies its village without applying its wall', async () => {
  using database = await prepareTestDatabase();

  const route = prepareOasisMovement(database);
  const owner = createTestVillage(database, 'Oasis owner');

  setTestBuildingLevel(database, owner.id, 'ROMAN_WALL', 20, 40);
  setTestIdleTroops(database, 'ROMAN_SCOUT', 10, route.originTileId);

  database.exec({
    sql: 'UPDATE oasis SET village_id = $village WHERE tile_id = $tile',
    bind: { $village: owner.id, $tile: route.targetTileId },
  });

  database.exec({
    sql: `
      INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
      SELECT $tile, $source, id, 10 FROM unit_ids WHERE unit = 'ROMAN_SCOUT'
    `,
    bind: { $tile: route.targetTileId, $source: owner.tileId },
  });

  createEvents<'troopMovementScouting'>(database, {
    ...route,
    type: 'troopMovementScouting',
    troops: { ROMAN_SCOUT: 10 },
    scoutingTarget: 'defensiveStructures',
  });

  const returning = resolveMission(database, 'troopMovementScouting');

  expect(returning.troops).toEqual({ ROMAN_SCOUT: 6 });

  const recipient = database.selectValue({
    sql: `
      SELECT r.village_id FROM reports r
      JOIN scouting_reports s ON s.report_id = r.id
      WHERE s.perspective = 'defender'
    `,
    schema: z.number(),
  });

  expect(recipient).toBe(owner.id);
});

const scoutDefendedVillage = (database: DbFacade, defenders: number) => {
  const { id: villageId, tileId: originTileId } = getTestVillage(database);
  const target = createTestVillage(database, 'Scout target', {
    resourceSite: { updatedAt: Date.now() },
  });

  setTestIdleTroops(database, 'ROMAN_SCOUT', 10, originTileId);
  setTestIdleTroops(database, 'ROMAN_SCOUT', defenders, target.tileId);

  createEvents<'troopMovementScouting'>(database, {
    type: 'troopMovementScouting',
    villageId,
    originTileId,
    targetTileId: target.tileId,
    troops: { ROMAN_SCOUT: 10 },
    scoutingTarget: 'resources',
  });

  const id = database.selectValue({
    sql: "SELECT id FROM events WHERE type = 'troopMovementScouting'",
    schema: z.number(),
  })!;

  resolveEvent(database, id, null);

  return database.selectObjects({
    sql: `SELECT perspective, successful, amount_after
          FROM scouting_reports s
          JOIN scouting_report_attacker_units a ON a.scouting_report_id = s.id
          ORDER BY perspective`,
    schema: z.object({
      perspective: z.string(),
      successful: z.number(),
      amount_after: z.number(),
    }),
  });
};

test('partial scout losses notify both sides and only survivors return', async () => {
  using database = await prepareTestDatabase();

  const { id } = getTestVillage(database);

  setTroopWheatProductionEffectValue(database, id, 20);

  const reports = scoutDefendedVillage(database, 10);

  expect(reports).toEqual([
    { perspective: 'attacker', successful: 1, amount_after: 6 },
    { perspective: 'defender', successful: 1, amount_after: 6 },
  ]);

  expect(getReturnEvent(database).troops).toEqual({ ROMAN_SCOUT: 6 });
  expect(getTroopWheatProductionEffectValue(database, id)).toBe(12);
});

test('intercepting all scouts leaves only a defender report and no return', async () => {
  using database = await prepareTestDatabase();

  const reports = scoutDefendedVillage(database, 20);

  expect(reports).toEqual([
    { perspective: 'defender', successful: 0, amount_after: 0 },
  ]);

  const returns = database.selectValue({
    sql: "SELECT COUNT(*) FROM events WHERE type = 'troopMovementReturn'",
    schema: z.number(),
  });

  expect(returns).toBe(0);
});

test('rejects mixed scouting parties', async () => {
  using database = await prepareTestDatabase();

  const route = prepareOasisMovement(database);

  expect(() =>
    createEvents<'troopMovementScouting'>(database, {
      ...route,
      type: 'troopMovementScouting',
      scoutingTarget: 'resources',
      troops: { ROMAN_SCOUT: 1, LEGIONNAIRE: 1 },
    }),
  ).toThrow('Only scouts can scout');
});
