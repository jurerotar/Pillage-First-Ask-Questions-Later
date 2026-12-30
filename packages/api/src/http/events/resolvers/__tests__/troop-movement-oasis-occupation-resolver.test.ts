import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
  setTestBuildingLevel,
  setTestIdleTroops,
  setTestServerConfiguration,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { createTroopMovementOasisOccupationEventMock } from '@pillage-first/mocks/event';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { getCreationRules } from '../../../../testing/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { adjustLoyalty, getLoyalty } from '../../../../utils/loyalty';
import { createControllerArgs } from '../../../controllers/__tests__/utils/controller-args';
import { getReport, getReports } from '../../../controllers/report-controllers';
import { resolveEvent } from '../../resolve-event';
import {
  getRepopulationCount,
  getReturnEvent,
  getTileIdByCoordinates,
} from './troop-movement-helpers';

describe('creation validation', () => {
  test('occupying an oasis requires a Rally Point', async () => {
    using database = await prepareTestDatabase();

    const route = prepareOccupation(database);
    setTestBuildingLevel(database, route.villageId, 'RALLY_POINT', 0, 39);

    expect(
      getCreationRules(
        database,
        createTroopMovementOasisOccupationEventMock({
          ...route,
          troops: { HERO: 1 },
        }),
      ).validate(Date.now()),
    ).toContain('A Rally Point is needed to send troops');
  });

  test('troopMovementOasisOccupation - rejects the movement if no free oasis occupation slots', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    database.exec({
      sql: 'UPDATE oasis SET village_id = null WHERE village_id = $village_id;',
      bind: { $village_id: villageId },
    });

    expect(
      getCreationRules(
        database,
        createTroopMovementOasisOccupationEventMock({
          villageId,
          targetTileId: getTileIdByCoordinates(database, { x: 1, y: 1 }),
          troops: { HERO: 1 },
        }),
      ).validate(Date.now()),
    ).toContain('No free oasis occupation slots available');
  });

  test('troopMovementOasisOccupation - accepts the movement if free oasis occupation slot exists', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId, tileId: originTileId } = getTestVillage(database);

    setTestBuildingLevel(database, villageId, 'HEROS_MANSION', 10);

    database.exec({
      sql: 'UPDATE oasis SET village_id = null WHERE village_id = $village_id;',
      bind: { $village_id: villageId },
    });

    expect(
      getCreationRules(
        database,
        createTroopMovementOasisOccupationEventMock({
          originTileId,
          villageId,
          targetTileId: getTileIdByCoordinates(database, { x: 1, y: 1 }),
          troops: { HERO: 1 },
        }),
      ).validate(Date.now()),
    ).toStrictEqual([]);
  });

  test('troopMovementOasisOccupation - rejects the movement if all slots are already used', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    setTestBuildingLevel(database, villageId, 'HEROS_MANSION', 10);

    database.exec({
      sql: 'UPDATE oasis SET village_id = null WHERE village_id = $village_id;',
      bind: { $village_id: villageId },
    });

    database.exec({
      sql: `
        UPDATE oasis
        SET village_id = $village_id
        WHERE tile_id = (SELECT tile_id FROM oasis LIMIT 1);
      `,
      bind: { $village_id: villageId },
    });

    expect(
      getCreationRules(
        database,
        createTroopMovementOasisOccupationEventMock({
          villageId,
          targetTileId: getTileIdByCoordinates(database, { x: 1, y: 1 }),
          troops: { HERO: 1 },
        }),
      ).validate(Date.now()),
    ).toContain('No free oasis occupation slots available');
  });

  test('troopMovementOasisOccupation - rejects the movement if target is not oasis', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    // Give some levels to hero's mansion so we don't get "No free oasis occupation slots available" error first
    setTestBuildingLevel(database, villageId, 'HEROS_MANSION', 10);

    database.exec({
      sql: 'DELETE FROM oasis WHERE tile_id = (SELECT id FROM tiles WHERE x = 2 AND y = 2)',
    });

    expect(
      getCreationRules(
        database,
        createTroopMovementOasisOccupationEventMock({
          villageId,
          targetTileId: getTileIdByCoordinates(database, { x: 2, y: 2 }),
          troops: { HERO: 1 },
        }),
      ).validate(Date.now()),
    ).toContain('Target must be an oasis');
  });

  test('troopMovementOasisOccupation - rejects the movement if already occupied by you', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);
    const { targetTileId, x, y } = database.selectObject({
      sql: `
        SELECT t.id AS targetTileId, t.x, t.y
        FROM tiles t
        JOIN oasis o ON o.tile_id = t.id
        LIMIT 1
      `,
      schema: z.strictObject({
        targetTileId: tileIdSchema,
        x: z.number(),
        y: z.number(),
      }),
    })!;

    database.exec({
      sql: `
        UPDATE oasis
        SET
          village_id = $villageId
        WHERE
          tile_id = (SELECT id FROM tiles WHERE x = $x AND y = $y)
      `,
      bind: { $villageId: villageId, $x: x, $y: y },
    });

    expect(
      getCreationRules(
        database,
        createTroopMovementOasisOccupationEventMock({
          villageId,
          targetTileId,
          troops: { HERO: 1 },
        }),
      ).validate(Date.now()),
    ).toContain('Oasis is already occupied by you');
  });
});

const prepareOccupation = (database: DbFacade) => {
  const { id: villageId, tileId: originTileId } = getTestVillage(database);
  const targetTileId = getTileIdByCoordinates(database, { x: 1, y: 1 });

  setTestBuildingLevel(database, villageId, 'HEROS_MANSION', 10);
  setTestIdleTroops(database, 'HERO', 1, originTileId);

  database.exec({
    sql: 'UPDATE oasis SET village_id = NULL WHERE village_id = $village OR tile_id = $tile',
    bind: { $village: villageId, $tile: targetTileId },
  });

  database.exec({
    sql: 'DELETE FROM troops WHERE tile_id = $tile',
    bind: { $tile: targetTileId },
  });

  return { villageId, originTileId, targetTileId };
};

const resolveOccupation = (database: DbFacade) => {
  const id = database.selectValue({
    sql: "SELECT id FROM events WHERE type = 'troopMovementOasisOccupation'",
    schema: z.number(),
  })!;

  resolveEvent(database, id, null);
};

const getOwner = (database: DbFacade, tileId: number) =>
  database.selectValue({
    sql: 'SELECT MAX(village_id) FROM oasis WHERE tile_id = $tile',
    bind: { $tile: tileId },
    schema: z.number().nullable(),
  });

const expectOasisReport = (
  database: DbFacade,
  player: { id: number | null; name: string },
) => {
  const targetName = player.id === null ? 'Unoccupied oasis' : 'Occupied oasis';
  const reports = getReports(database, createControllerArgs<'/reports'>({}));

  expect(reports).toMatchObject([{ summary: { targetName } }]);

  const report = getReport(
    database,
    createControllerArgs<'/reports/:reportId'>({
      path: { reportId: reports[0].id },
    }),
  );

  expect(report).toMatchObject({
    summary: { targetName },
    battle: { defender: { player, village: { name: targetName } } },
  });
};

test('occupying a previously raided oasis keeps Nature as the raid defender', async () => {
  using database = await prepareTestDatabase();
  const route = prepareOccupation(database);
  setTestIdleTroops(database, 'LEGIONNAIRE', 5, route.originTileId);

  createEvents<'troopMovementRaid'>(database, {
    ...route,
    type: 'troopMovementRaid',
    troops: { LEGIONNAIRE: 5 },
  });
  const raidId = database.selectValue({
    sql: "SELECT id FROM events WHERE type = 'troopMovementRaid'",
    schema: z.int(),
  })!;
  resolveEvent(database, raidId, null);

  database.exec({
    sql: 'UPDATE oasis SET village_id = $village WHERE tile_id = $tile',
    bind: { $village: route.villageId, $tile: route.targetTileId },
  });
  expectOasisReport(database, { id: null, name: 'Nature' });
});

test('a victorious hero occupies the oasis and returns with experience', async () => {
  using database = await prepareTestDatabase();

  const route = prepareOccupation(database);

  setTestServerConfiguration(database, { speed: 1 });

  setTestIdleTroops(database, 'RAT', 1, route.targetTileId);

  createEvents<'troopMovementOasisOccupation'>(database, {
    ...route,
    type: 'troopMovementOasisOccupation',
    troops: { HERO: 1 },
  });

  resolveOccupation(database);

  expect(getOwner(database, route.targetTileId)).toBe(route.villageId);
  expectOasisReport(database, { id: null, name: 'Nature' });
  expect(getReturnEvent(database)).toMatchObject({
    originTileId: route.targetTileId,
    targetTileId: route.originTileId,
    originalMovementType: 'troopMovementOasisOccupation',
    troops: { HERO: 1 },
  });

  const hero = database.selectObject({
    sql: 'SELECT health, experience FROM heroes WHERE village_id = $village',
    bind: { $village: route.villageId },
    schema: z.object({ health: z.number(), experience: z.number() }),
  })!;

  expect(hero.health).toBeLessThan(100);
  expect(hero.experience).toBeGreaterThan(0);

  const conquest = database.selectObject({
    sql: 'SELECT succeeded, loyalty_after FROM battle_report_conquests',
    schema: z.object({ succeeded: z.number(), loyalty_after: z.number() }),
  });

  expect(conquest).toEqual({ succeeded: 1, loyalty_after: 0 });

  expect(
    database.selectValue({
      sql: 'SELECT COUNT(*) FROM troops WHERE tile_id = $tile AND source_tile_id = $tile',
      bind: { $tile: route.targetTileId },
      schema: z.number(),
    }),
  ).toBe(0);

  expect(getRepopulationCount(database, route.targetTileId)).toBe(0);

  const arrival = getReturnEvent(database).startsAt;
  const loyalty = getLoyalty(database, route.targetTileId, arrival);

  expect(loyalty.loyalty).toBe(0);
  expect(loyalty.loyaltyIncreaseInterval).toBe(30 * 60 * 1000);
  expect(
    getLoyalty(database, route.targetTileId, arrival + 30 * 60 * 1000).loyalty,
  ).toBe(1);
});

test('defending animals can kill the hero and prevent occupation and return', async () => {
  using database = await prepareTestDatabase();

  const route = prepareOccupation(database);

  setTestIdleTroops(database, 'ELEPHANT', 10, route.targetTileId);

  createEvents<'troopMovementOasisOccupation'>(database, {
    ...route,
    type: 'troopMovementOasisOccupation',
    troops: { HERO: 1 },
  });

  resolveOccupation(database);

  expect(getOwner(database, route.targetTileId)).toBeNull();

  const health = database.selectValue({
    sql: 'SELECT health FROM heroes WHERE village_id = $village',
    bind: { $village: route.villageId },
    schema: z.number(),
  });

  expect(health).toBe(0);

  const defenders = database.selectValue({
    sql: 'SELECT amount FROM troops WHERE tile_id = $tile AND source_tile_id = $tile',
    bind: { $tile: route.targetTileId },
    schema: z.number(),
  });

  expect(defenders).toBeGreaterThan(0);
  expect(getRepopulationCount(database, route.targetTileId)).toBe(0);

  const returns = database.selectValue({
    sql: "SELECT COUNT(*) FROM events WHERE type = 'troopMovementReturn'",
    schema: z.number(),
  });

  expect(returns).toBe(0);
});

test('a slot lost in transit prevents conquest even if the hero survives', async () => {
  using database = await prepareTestDatabase();

  const route = prepareOccupation(database);

  createEvents<'troopMovementOasisOccupation'>(database, {
    ...route,
    type: 'troopMovementOasisOccupation',
    troops: { HERO: 1 },
  });

  setTestBuildingLevel(database, route.villageId, 'HEROS_MANSION', 9);

  resolveOccupation(database);

  expect(getOwner(database, route.targetTileId)).toBeNull();
  expect(getRepopulationCount(database, route.targetTileId)).toBe(1);
  expect(getReturnEvent(database).troops).toEqual({ HERO: 1 });
});

test('rejects oases outside the Hero’s Mansion range', async () => {
  using database = await prepareTestDatabase();

  const route = prepareOccupation(database);
  const targetTileId = database.selectValue({
    sql: 'SELECT o.tile_id FROM oasis o JOIN tiles t ON t.id = o.tile_id WHERE ABS(t.x) > 3 LIMIT 1',
    schema: tileIdSchema,
  })!;

  expect(() =>
    createEvents<'troopMovementOasisOccupation'>(database, {
      ...route,
      targetTileId,
      type: 'troopMovementOasisOccupation',
      troops: { HERO: 1 },
    }),
  ).toThrow('Oasis is out of range');
});

test('surviving soldiers return without conquering if their hero dies', async () => {
  using database = await prepareTestDatabase();

  const route = prepareOccupation(database);

  database.exec({
    sql: 'UPDATE heroes SET health = 1, next_health_regeneration_at = NULL WHERE village_id = $village',
    bind: { $village: route.villageId },
  });

  setTestIdleTroops(database, 'RAT', 10, route.targetTileId);
  setTestIdleTroops(database, 'LEGIONNAIRE', 10, route.originTileId);

  createEvents<'troopMovementOasisOccupation'>(database, {
    ...route,
    type: 'troopMovementOasisOccupation',
    troops: { HERO: 1, LEGIONNAIRE: 10 },
  });

  resolveOccupation(database);

  expect(getOwner(database, route.targetTileId)).toBeNull();

  const { troops } = getReturnEvent(database);

  expect(troops.HERO).toBeUndefined();
  expect(troops.LEGIONNAIRE).toBeGreaterThan(0);
  expect(troops.LEGIONNAIRE).toBeLessThan(10);

  const animals = database.selectValue({
    sql: 'SELECT COUNT(*) FROM troops WHERE tile_id = $tile',
    bind: { $tile: route.targetTileId },
    schema: z.number(),
  });

  expect(animals).toBe(0);
  expect(getRepopulationCount(database, route.targetTileId)).toBe(1);
});

const assignEnemyOasis = (database: DbFacade, tileId: number) => {
  const owner = database.selectObject({
    sql: 'SELECT id, tile_id FROM villages WHERE player_id != $player LIMIT 1',
    bind: { $player: PLAYER_ID },
    schema: z.object({ id: z.number(), tile_id: tileIdSchema }),
  })!;

  database.exec({
    sql: 'UPDATE oasis SET village_id = NULL WHERE village_id = $owner',
    bind: { $owner: owner.id },
  });

  database.exec({
    sql: 'UPDATE oasis SET village_id = $owner WHERE tile_id = $tile',
    bind: { $owner: owner.id, $tile: tileId },
  });

  return owner;
};

test('a victory against reinforcements reduces loyalty and reports only to the human attacker', async () => {
  using database = await prepareTestDatabase();

  const route = prepareOccupation(database);
  const owner = assignEnemyOasis(database, route.targetTileId);

  database.exec({
    sql: `
      INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
      SELECT $target, $source, id, 1 FROM unit_ids WHERE unit = 'LEGIONNAIRE'
    `,
    bind: { $target: route.targetTileId, $source: owner.tile_id },
  });

  setTestIdleTroops(database, 'LEGIONNAIRE', 20, route.originTileId);

  createEvents<'troopMovementOasisOccupation'>(database, {
    ...route,
    type: 'troopMovementOasisOccupation',
    troops: { HERO: 1, LEGIONNAIRE: 20 },
  });

  resolveOccupation(database);

  const returning = getReturnEvent(database);

  expect(getOwner(database, route.targetTileId)).toBe(owner.id);
  expect(
    getLoyalty(database, route.targetTileId, returning.startsAt).loyalty,
  ).toBe(60);

  const stationed = database.selectValue({
    sql: 'SELECT COUNT(*) FROM troops WHERE tile_id = $tile',
    bind: { $tile: route.targetTileId },
    schema: z.number(),
  });

  expect(stationed).toBe(0);

  const reports = database.selectValues({
    sql: `
      SELECT DISTINCT r.village_id
      FROM reports r
      JOIN battle_reports b ON b.report_id = r.id
      JOIN battle_report_conquests c ON c.battle_id = b.id
      JOIN battle_report_participants p ON p.battle_id = b.id
      JOIN battle_report_heroes h ON h.battle_participant_id = p.id
      JOIN battle_report_units u ON u.battle_participant_id = p.id
    `,
    schema: z.number(),
  });

  expect(reports).toEqual([route.villageId]);
});

const attackEnemyOasis = (
  database: DbFacade,
  holdings: number,
  loyalty = 100,
) => {
  const route = prepareOccupation(database);
  const owner = assignEnemyOasis(database, route.targetTileId);

  database.exec({
    sql: `
      UPDATE oasis SET village_id = $owner
      WHERE tile_id IN (
        SELECT DISTINCT tile_id FROM oasis WHERE village_id IS NULL
        ORDER BY tile_id LIMIT $additional
      )
    `,
    bind: { $owner: owner.id, $additional: holdings - 1 },
  });

  adjustLoyalty(database, route.targetTileId, loyalty - 100);
  setTestIdleTroops(database, 'LEGIONNAIRE', 5, route.originTileId);

  createEvents<'troopMovementOasisOccupation'>(database, {
    ...route,
    type: 'troopMovementOasisOccupation',
    troops: { HERO: 1, LEGIONNAIRE: 5 },
  });

  resolveOccupation(database);

  return { ...route, previousOwner: owner };
};

test('transfers an occupied oasis when the last loyalty is lost', async () => {
  using database = await prepareTestDatabase();

  const route = attackEnemyOasis(database, 1, 10);

  expect(getOwner(database, route.targetTileId)).toBe(route.villageId);

  const defender = database.selectObject({
    sql: 'SELECT p.id, p.name FROM players p JOIN villages v ON v.player_id = p.id WHERE v.id = $village',
    bind: { $village: route.previousOwner.id },
    schema: z.object({ id: z.int(), name: z.string() }),
  })!;
  expectOasisReport(database, defender);

  database.exec({
    sql: 'UPDATE oasis SET village_id = NULL WHERE tile_id = $tile',
    bind: { $tile: route.targetTileId },
  });
  expectOasisReport(database, defender);
});

test('a village holding two oases loses 60 loyalty per victory', async () => {
  using database = await prepareTestDatabase();

  const route = attackEnemyOasis(database, 2);
  const arrival = getReturnEvent(database).startsAt;

  expect(getLoyalty(database, route.targetTileId, arrival).loyalty).toBe(40);
});

test('a village holding three oases loses the targeted oasis in one defeat', async () => {
  using database = await prepareTestDatabase();

  const route = attackEnemyOasis(database, 3);

  expect(getOwner(database, route.targetTileId)).toBe(route.villageId);
});

test('returns without combat if the oasis became friendly in transit', async () => {
  using database = await prepareTestDatabase();

  const route = prepareOccupation(database);

  createEvents<'troopMovementOasisOccupation'>(database, {
    ...route,
    type: 'troopMovementOasisOccupation',
    troops: { HERO: 1 },
  });

  database.exec({
    sql: 'UPDATE oasis SET village_id = $owner WHERE tile_id = $tile',
    bind: { $owner: route.villageId, $tile: route.targetTileId },
  });

  resolveOccupation(database);

  expect(getReturnEvent(database).troops).toEqual({ HERO: 1 });

  const battles = database.selectValue({
    sql: 'SELECT COUNT(*) FROM battle_reports WHERE target_tile_id = $tile',
    bind: { $tile: route.targetTileId },
    schema: z.number(),
  });

  expect(battles).toBe(0);
});
