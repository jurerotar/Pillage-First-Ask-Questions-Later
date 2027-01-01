import { afterEach, describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  getTestVillage,
  prepareTestDatabase,
  prepareTestOasisWithAnimals,
  setTestBuildingLevel,
  setTestIdleTroops,
  setTestServerConfiguration,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { ANIMAL_CAGE_ITEM_ID } from '@pillage-first/game-assets/utils/hunters-lodge';
import { getUnitsByTribeWithHero } from '@pillage-first/game-assets/utils/units';
import {
  createGameEventMock,
  createResourceTransferEventMock,
  createTroopMovementAdventureEventMock,
  createTroopMovementAttackEventMock,
  createTroopMovementFindNewVillageEventMock,
  createTroopMovementOasisOccupationEventMock,
  createTroopMovementRaidEventMock,
  createTroopMovementReinforcementsEventMock,
  createTroopMovementRelocationEventMock,
  createTroopMovementReturnEventMock,
} from '@pillage-first/mocks/event';
import { createEventDtoSchema } from '@pillage-first/types/dtos/event';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { tribeSchema } from '@pillage-first/types/models/tribe';
import { villageSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { insertEventFixture } from '../../../testing/event-resolver-helpers';
import { insertEvents } from '../../../utils/insert-events';
import { resolveEvent } from '../../events/resolve-event';
import { createNewEvents } from '../event-controllers';
import { getReport, getTileReports } from '../report-controllers';
import { troopMovementValidationBodySchema } from '../schemas/troop-movement-schemas';
import {
  cancelTroopMovement,
  getTileTroopMovements,
  getVillageTroopMovementStats,
  getVillageTroopMovements,
  validateTroopMovement,
} from '../troop-movement-controllers';
import { createControllerArgs } from './utils/controller-args';

describe('troop-movement-controllers', () => {
  test('includes loot on returning player troops', async () => {
    using database = await prepareTestDatabase();

    const home = getTestVillage(database);
    const away = createTestVillage(database, 'Loot destination');

    insertEvents(database, [
      createTroopMovementReturnEventMock({
        villageId: home.id,
        originTileId: away.tileId,
        targetTileId: home.tileId,
        startsAt: Date.now(),
        duration: 60_000,
        originalMovementType: 'troopMovementRaid',
        loot: [100, 200, 0, 50],
        troops: { LEGIONNAIRE: 3 },
      }),
    ]);

    const result = getVillageTroopMovements(
      database,
      createControllerArgs<'/tiles/:tileId/troop-movements'>({
        path: { tileId: home.tileId },
      }),
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      type: 'troopMovementReturn',
      loot: [100, 200, 0, 50],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('requires a scouting target for both validation and event creation', () => {
    const movement = {
      type: 'troopMovementScouting',
      originTileId: 1,
      targetTileId: 2,
      troops: { ROMAN_SCOUT: 1 },
    };

    expect(
      troopMovementValidationBodySchema.safeParse(movement).error?.issues,
    ).toContainEqual(expect.objectContaining({ path: ['scoutingTarget'] }));

    expect(
      createEventDtoSchema.safeParse({ ...movement, villageId: 1 }).error
        ?.issues,
    ).toContainEqual(expect.objectContaining({ path: ['scoutingTarget'] }));
  });

  test('validateTroopMovement should return validation errors', async () => {
    using database = await prepareTestDatabase();
    const village = getTestVillage(database);

    const result = validateTroopMovement(
      database,
      createControllerArgs<'/troop-movements/validate', 'post'>({
        body: {
          type: 'troopMovementAttack',
          originTileId: village.tileId,
          targetTileId: 999_999,
          troops: { LEGIONNAIRE: 1 },
        },
      }),
    );

    expect(result.errors).toContain('Target tile does not exist');
    expect(result.errors).toContain('Target must be a village or an oasis');
  });

  test('rejects self-raids in both preview and event creation', async () => {
    using database = await prepareTestDatabase();

    const { id, tileId } = getTestVillage(database);

    const body = {
      type: 'troopMovementRaid' as const,
      originTileId: tileId,
      targetTileId: tileId,
      troops: { HERO: 1 },
    };

    const error = 'A village cannot raid itself';
    const preview = validateTroopMovement(
      database,
      createControllerArgs<'/troop-movements/validate', 'post'>({ body }),
    );

    expect(preview.errors).toEqual([error]);

    expect(() =>
      createNewEvents(
        database,
        createControllerArgs<'/events', 'post'>({
          body: { ...body, villageId: id },
        }),
      ),
    ).toThrow(error);

    expect(
      database.selectValue({
        sql: "SELECT COUNT(*) FROM events WHERE type = 'troopMovementRaid'",
        schema: z.number(),
      }),
    ).toBe(0);
  });

  test('rejects scouting the sending village in preview and event creation', async () => {
    using database = await prepareTestDatabase();

    const { id, tileId } = getTestVillage(database);
    setTestIdleTroops(database, 'ROMAN_SCOUT', 1, tileId);

    const body = {
      type: 'troopMovementScouting',
      scoutingTarget: 'resources',
      originTileId: tileId,
      targetTileId: tileId,
      troops: { ROMAN_SCOUT: 1 },
    } as const;

    const error = 'A village cannot scout itself';
    const preview = validateTroopMovement(
      database,
      createControllerArgs<'/troop-movements/validate', 'post'>({ body }),
    );

    expect(preview.errors).toEqual([error]);

    expect(() =>
      createNewEvents(
        database,
        createControllerArgs<'/events', 'post'>({
          body: { ...body, villageId: id },
        }),
      ),
    ).toThrow(error);
  });

  test('a raid requires a completed Rally Point in the sending village', async () => {
    using database = await prepareTestDatabase();

    const village = getTestVillage(database);
    const targetTileId = database.selectValue({
      sql: 'SELECT tile_id FROM oasis LIMIT 1',
      schema: z.number(),
    })!;

    const previewRaid = () =>
      validateTroopMovement(
        database,
        createControllerArgs<'/troop-movements/validate', 'post'>({
          body: {
            type: 'troopMovementRaid',
            originTileId: village.tileId,
            targetTileId,
            troops: { HERO: 1 },
          },
        }),
      );

    setTestBuildingLevel(database, village.id, 'RALLY_POINT', 0, 39);

    expect(previewRaid().errors).toStrictEqual([
      'A Rally Point is needed to send troops',
    ]);

    setTestBuildingLevel(database, village.id, 'RALLY_POINT', 1, 39);

    expect(previewRaid().errors).toStrictEqual([]);
  });

  test('raid preview rejects a mixed army if one unit is unavailable', async () => {
    using database = await prepareTestDatabase();

    const { tileId: originTileId } = getTestVillage(database);
    const targetTileId = database.selectValue({
      sql: 'SELECT tile_id FROM oasis LIMIT 1',
      schema: z.number(),
    })!;

    const result = validateTroopMovement(
      database,
      createControllerArgs<'/troop-movements/validate', 'post'>({
        body: {
          type: 'troopMovementRaid',
          originTileId,
          targetTileId,
          troops: { HERO: 1, LEGIONNAIRE: 999999 },
        },
      }),
    );

    expect(result.errors).toStrictEqual(['Not enough troops available']);
  });

  test('adventure preview counts accrued points without spending them', async () => {
    using database = await prepareTestDatabase();

    const { tileId } = getTestVillage(database);
    vi.useFakeTimers();
    vi.setSystemTime(9 * 60 * 60 * 1000);

    setTestServerConfiguration(database, { createdAt: 0 });
    database.exec({
      sql: 'UPDATE hero_adventures SET available = 0, last_updated_at = 0',
    });

    const result = validateTroopMovement(
      database,
      createControllerArgs<'/troop-movements/validate', 'post'>({
        body: {
          type: 'troopMovementAdventure',
          originTileId: tileId,
          targetTileId: tileId,
          troops: { HERO: 1 },
        },
      }),
    );

    expect(result.errors).toStrictEqual([]);
    expect(
      database.selectValue({
        sql: 'SELECT last_updated_at FROM hero_adventures LIMIT 1',
        schema: z.number(),
      }),
    ).toBe(0);
  });

  test('return preview accepts an empty party', async () => {
    using database = await prepareTestDatabase();

    const { tileId } = getTestVillage(database);
    const result = validateTroopMovement(
      database,
      createControllerArgs<'/troop-movements/validate', 'post'>({
        body: {
          type: 'troopMovementReturn',
          originTileId: tileId,
          targetTileId: tileId,
          troops: {},
        },
      }),
    );

    expect(result.errors).toStrictEqual([]);
  });

  test('founding preview reports both occupied tiles and mixed parties', async () => {
    using database = await prepareTestDatabase();

    const village = getTestVillage(database);

    const result = validateTroopMovement(
      database,
      createControllerArgs<'/troop-movements/validate', 'post'>({
        body: {
          type: 'troopMovementFindNewVillage',
          originTileId: village.tileId,
          targetTileId: village.tileId,
          troops: { GAUL_SETTLER: 3, PHALANX: 1 },
        },
      }),
    );

    expect(result.errors).toContain('Target tile must be unoccupied');

    expect(result.errors).toContain('Exactly 3 settlers must be selected');
  });

  test('movement preview rejects a missing origin village', async () => {
    using database = await prepareTestDatabase();

    const result = validateTroopMovement(
      database,
      createControllerArgs<'/troop-movements/validate', 'post'>({
        body: {
          type: 'troopMovementRaid',
          originTileId: 999_999,
          targetTileId: getTestVillage(database).tileId,
          troops: { PHALANX: 1 },
        },
      }),
    );

    expect(result.errors).toStrictEqual(['Origin village does not exist']);
  });

  test('getVillageTroopMovements should return outgoing and incoming movements', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events' });

    const currentVillage = getTestVillage(database);
    const targetVillage = createTestVillage(database, 'Movement Target');
    const roster = getUnitsByTribeWithHero(currentVillage.tribe);
    const unitId = roster[0].id;

    insertEvents(database, [
      createTroopMovementAttackEventMock({
        villageId: currentVillage.id,
        originTileId: currentVillage.tileId,
        targetTileId: targetVillage.tileId,
        startsAt: 1000,
        duration: 500,
        troops: { [unitId]: 3 },
      }),
      createTroopMovementReinforcementsEventMock({
        villageId: targetVillage.id,
        originTileId: targetVillage.tileId,
        targetTileId: currentVillage.tileId,
        startsAt: 2000,
        duration: 500,
        troops: { [unitId]: 3 },
      }),
    ]);

    const result = getVillageTroopMovements(
      database,
      createControllerArgs<'/tiles/:tileId/troop-movements'>({
        path: { tileId: currentVillage.tileId },
      }),
    );

    expect(result).toHaveLength(2);
    expect(result.map(({ type }) => type)).toStrictEqual([
      'troopMovementAttack',
      'troopMovementReinforcements',
    ]);
    const displayTroops = roster.map(({ id }) => ({
      unitId: id,
      amount: id === unitId ? 3 : 0,
    }));
    expect(result[0]).toMatchObject({
      originatingVillageId: currentVillage.id,
      targetTileId: targetVillage.tileId,
      troops: displayTroops,
    });
    expect(result[1]).toMatchObject({
      originatingVillageId: targetVillage.id,
      targetTileId: currentVillage.tileId,
      troops: displayTroops,
    });
  });

  test('shows incoming reinforcements from another player', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events' });

    const home = getTestVillage(database);
    const sender = database.selectObject({
      sql: 'SELECT id, tile_id FROM villages WHERE player_id != $player_id LIMIT 1',
      bind: { $player_id: PLAYER_ID },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    insertEvents(database, [
      createTroopMovementReinforcementsEventMock({
        villageId: sender.id,
        originTileId: sender.tile_id,
        targetTileId: home.tileId,
        startsAt: 1000,
        duration: 500,
        troops: { LEGIONNAIRE: 3 },
      }),
    ]);

    const result = getVillageTroopMovements(
      database,
      createControllerArgs<'/tiles/:tileId/troop-movements'>({
        path: { tileId: home.tileId },
      }),
    );

    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('troopMovementReinforcements');
  });

  test('counts a hero returning from an adventure on the home tile as incoming', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events' });

    const home = getTestVillage(database);

    insertEvents(database, [
      createTroopMovementReturnEventMock({
        villageId: home.id,
        originTileId: home.tileId,
        targetTileId: home.tileId,
        startsAt: 1000,
        duration: 500,
        troops: { HERO: 1 },
        originalMovementType: 'troopMovementAdventure',
      }),
    ]);

    const movements = getVillageTroopMovements(
      database,
      createControllerArgs<'/tiles/:tileId/troop-movements'>({
        path: { tileId: home.tileId },
      }),
    );

    expect(movements.map(({ category }) => category)).toStrictEqual([
      'deploymentIncoming',
    ]);

    const roster = getUnitsByTribeWithHero(home.tribe);
    expect(movements[0].troops).toStrictEqual(
      roster.map(({ id }) => ({ unitId: id, amount: id === 'HERO' ? 1 : 0 })),
    );

    const stats = getVillageTroopMovementStats(
      database,
      createControllerArgs<'/tiles/:tileId/troop-movements/stats'>({
        path: { tileId: home.tileId },
      }),
    );

    expect(stats).toStrictEqual([
      { type: 'deploymentIncoming', count: 1, earliestResolvesAt: 1500 },
    ]);
  });

  test('returns use the actual departure tile and count as incoming at home', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events' });

    const home = getTestVillage(database);
    const away = createTestVillage(database, 'Return Origin');

    insertEvents(database, [
      createTroopMovementReturnEventMock({
        villageId: home.id,
        originTileId: away.tileId,
        targetTileId: home.tileId,
        startsAt: 1000,
        duration: 500,
        originalMovementType: 'troopMovementRaid',
        troops: { LEGIONNAIRE: 3 },
      }),
    ]);

    const result = getVillageTroopMovements(
      database,
      createControllerArgs<'/tiles/:tileId/troop-movements'>({
        path: { tileId: home.tileId },
      }),
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      originatingVillageId: away.id,
      originatingTileId: away.tileId,
      targetTileId: home.tileId,
    });

    const stats = getVillageTroopMovementStats(
      database,
      createControllerArgs<'/tiles/:tileId/troop-movements/stats'>({
        path: { tileId: home.tileId },
      }),
    );

    expect(stats).toStrictEqual([
      { type: 'deploymentIncoming', count: 1, earliestResolvesAt: 1500 },
    ]);

    database.exec({
      sql: 'DELETE FROM villages WHERE id = $id',
      bind: { $id: away.id },
    });

    const oasisReturn = getVillageTroopMovements(
      database,
      createControllerArgs<'/tiles/:tileId/troop-movements'>({
        path: { tileId: home.tileId },
      }),
    );

    expect(oasisReturn[0]).toMatchObject({
      originatingVillageId: null,
      originatingVillageName: null,
      originatingTileId: away.tileId,
    });
  });

  test.each(['troopMovementAttack', 'troopMovementRaid'] as const)(
    'reveals enemy %s unit types only within the threshold',
    async (type) => {
      using database = await prepareTestDatabase();

      database.exec({ sql: 'DELETE FROM events' });

      const home = getTestVillage(database);
      const enemy = database.selectObject({
        sql: `
          SELECT v.id, v.tile_id, t.tribe
          FROM villages v
          JOIN players p ON p.id = v.player_id
          JOIN tribe_ids t ON t.id = p.tribe_id
          WHERE v.player_id != $player_id
          LIMIT 1;
        `,
        bind: { $player_id: PLAYER_ID },
        schema: z.strictObject({
          id: villageSchema.shape.id,
          tile_id: villageSchema.shape.tileId,
          tribe: tribeSchema,
        }),
      })!;
      const roster = getUnitsByTribeWithHero(enemy.tribe);
      const unitId = roster[0].id;
      const friendlyRoster = getUnitsByTribeWithHero(home.tribe);
      const friendlyUnitId = friendlyRoster[0].id;
      const createMovement =
        type === 'troopMovementAttack'
          ? createTroopMovementAttackEventMock
          : createTroopMovementRaidEventMock;

      insertEvents(database, [
        createMovement({
          villageId: enemy.id,
          originTileId: enemy.tile_id,
          targetTileId: home.tileId,
          startsAt: 1000,
          duration: 500,
          troops: { [unitId]: 2, HERO: 1 },
        }),
        createMovement({
          villageId: home.id,
          originTileId: home.tileId,
          targetTileId: enemy.tile_id,
          startsAt: 2000,
          duration: 500,
          troops: { [friendlyUnitId]: 3 },
        }),
      ]);

      const result = getVillageTroopMovements(
        database,
        createControllerArgs<'/tiles/:tileId/troop-movements'>({
          path: { tileId: home.tileId },
        }),
      );

      expect(result).toHaveLength(2);
      expect(result[0].troops).toEqual(
        roster.map(({ id }) => ({ unitId: id, amount: '?' })),
      );
      expect(result[1].troops).toEqual(
        friendlyRoster.map(({ id }) => ({
          unitId: id,
          amount: id === friendlyUnitId ? 3 : 0,
        })),
      );

      database.exec({
        sql: `
          UPDATE effects
          SET value = 3
          WHERE tile_id = $tile_id
            AND effect_id = (SELECT id FROM effect_ids WHERE effect = 'revealedIncomingTroopsAmount');
        `,
        bind: { $tile_id: home.tileId },
      });

      const revealed = getVillageTroopMovements(
        database,
        createControllerArgs<'/tiles/:tileId/troop-movements'>({
          path: { tileId: home.tileId },
        }),
      );

      expect(revealed[0].troops).toEqual(
        roster.map(({ id }) => ({
          unitId: id,
          amount: id === unitId || id === 'HERO' ? '?' : 0,
        })),
      );
    },
  );

  test('getVillageTroopMovements should hide incoming scouting and keep outgoing scouting', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events' });

    const currentVillage = getTestVillage(database);
    const otherVillage = createTestVillage(database, 'Scout Target');

    insertEvents(database, [
      createGameEventMock('troopMovementScouting', {
        villageId: otherVillage.id,
        originTileId: otherVillage.tileId,
        targetTileId: currentVillage.tileId,
        startsAt: 1000,
        duration: 500,
        scoutingTarget: 'resources',
        troops: { ROMAN_SCOUT: 3 },
      }),
      createTroopMovementAttackEventMock({
        villageId: otherVillage.id,
        originTileId: otherVillage.tileId,
        targetTileId: currentVillage.tileId,
        startsAt: 1500,
        duration: 500,
        troops: { LEGIONNAIRE: 3 },
      }),
      createGameEventMock('troopMovementScouting', {
        villageId: currentVillage.id,
        originTileId: currentVillage.tileId,
        targetTileId: otherVillage.tileId,
        startsAt: 2000,
        duration: 500,
        scoutingTarget: 'defensiveStructures',
        troops: { ROMAN_SCOUT: 3 },
      }),
    ]);

    const result = getVillageTroopMovements(
      database,
      createControllerArgs<'/tiles/:tileId/troop-movements'>({
        path: { tileId: currentVillage.tileId },
      }),
    );

    expect(result).toHaveLength(2);
    expect(
      result.map(({ type, originatingVillageId }) => ({
        type,
        originatingVillageId,
      })),
    ).toStrictEqual([
      {
        type: 'troopMovementAttack',
        originatingVillageId: otherVillage.id,
      },
      {
        type: 'troopMovementScouting',
        originatingVillageId: currentVillage.id,
      },
    ]);

    const stats = getVillageTroopMovementStats(
      database,
      createControllerArgs<'/tiles/:tileId/troop-movements/stats'>({
        path: { tileId: currentVillage.tileId },
      }),
    );

    expect(stats).toStrictEqual(
      expect.arrayContaining([
        {
          type: 'offensiveMovementIncoming',
          count: 1,
          earliestResolvesAt: 2000,
        },
        {
          type: 'offensiveMovementOutgoing',
          count: 1,
          earliestResolvesAt: 2500,
        },
      ]),
    );
    expect(
      stats.find((stat) => stat.type === 'offensiveMovementIncoming')?.count,
    ).toBe(1);
  });

  test('tile movements include other villages, incoming attacks, and returns while excluding unrelated routes', async () => {
    using database = await prepareTestDatabase();
    using _clock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    database.exec({ sql: 'DELETE FROM events;' });

    const home = getTestVillage(database);
    const secondHome = createTestVillage(database, 'Second Home');

    const enemy = database.selectObject({
      sql: 'SELECT id, tile_id FROM villages WHERE player_id != 1 LIMIT 1;',
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const base = {
      villageId: home.id,
      originTileId: home.tileId,
      targetTileId: enemy.tile_id,
      startsAt: 0,
      duration: 4000,
    };

    const movement = { ...base, troops: { LEGIONNAIRE: 3 } };

    const raidId = insertEventFixture(
      database,
      createTroopMovementRaidEventMock(movement),
    );

    const secondRaidId = insertEventFixture(
      database,
      createTroopMovementAttackEventMock({
        ...movement,
        villageId: secondHome.id,
        originTileId: secondHome.tileId,
        duration: 2000,
      }),
    );

    const returnId = insertEventFixture(
      database,
      createTroopMovementReturnEventMock({
        ...movement,
        originTileId: enemy.tile_id,
        targetTileId: home.tileId,
        duration: 3000,
        originalMovementType: 'troopMovementRaid',
      }),
    );

    const incomingId = insertEventFixture(
      database,
      createTroopMovementAttackEventMock({
        ...movement,
        villageId: enemy.id,
        originTileId: enemy.tile_id,
        targetTileId: home.tileId,
        duration: 1500,
      }),
    );

    insertEvents(database, [
      createTroopMovementRaidEventMock({
        ...movement,
        villageId: enemy.id,
      }),
      createTroopMovementRaidEventMock({
        ...movement,
        duration: 1000,
      }),
      createTroopMovementRaidEventMock({
        ...movement,
        startsAt: 2000,
      }),
      createResourceTransferEventMock({ ...base, targetVillageId: enemy.id }),
      createTroopMovementAdventureEventMock(base),
      createTroopMovementRaidEventMock({
        ...movement,
        targetTileId: secondHome.tileId,
      }),
    ]);

    const movements = getTileTroopMovements(
      database,
      createControllerArgs<'/tiles/:tileId/movements'>({
        path: { tileId: enemy.tile_id },
      }),
    );

    expect(movements.map(({ id }) => id)).toStrictEqual([
      incomingId,
      secondRaidId,
      returnId,
      raidId,
    ]);
  });

  test('tile movements include attacks arriving at owned oases', async () => {
    using database = await prepareTestDatabase();
    using _clock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    database.exec({ sql: 'DELETE FROM events;' });

    const home = getTestVillage(database);

    const enemy = database.selectObject({
      sql: 'SELECT id, tile_id FROM villages WHERE player_id != 1 LIMIT 1;',
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const oasisTileId = database.selectValue({
      sql: 'SELECT tile_id FROM oasis LIMIT 1;',
      schema: z.number(),
    })!;

    database.exec({
      sql: 'UPDATE oasis SET village_id = $village_id WHERE tile_id = $tile_id;',
      bind: { $village_id: home.id, $tile_id: oasisTileId },
    });

    const eventId = insertEventFixture(
      database,
      createTroopMovementAttackEventMock({
        villageId: enemy.id,
        originTileId: enemy.tile_id,
        targetTileId: oasisTileId,
        startsAt: 0,
        duration: 2000,
        troops: { LEGIONNAIRE: 3 },
      }),
    );

    expect(
      getTileTroopMovements(
        database,
        createControllerArgs<'/tiles/:tileId/movements'>({
          path: { tileId: oasisTileId },
        }),
      ).map(({ id }) => id),
    ).toStrictEqual([eventId]);
  });

  test('movement routes distinguish the actual return origin from the home village', async () => {
    using database = await prepareTestDatabase();
    using _clock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    database.exec({ sql: 'DELETE FROM events;' });

    const home = getTestVillage(database);
    const target = createTestVillage(database, 'Return Origin');

    const eventId = insertEventFixture(
      database,
      createTroopMovementReturnEventMock({
        villageId: home.id,
        originTileId: target.tileId,
        targetTileId: home.tileId,
        startsAt: 1000,
        duration: 500,
        originalMovementType: 'troopMovementRaid',
        troops: { LEGIONNAIRE: 3 },
      }),
    );

    const movements = getTileTroopMovements(
      database,
      createControllerArgs<'/tiles/:tileId/movements'>({
        path: { tileId: home.tileId },
      }),
    );

    const coordinates = (tileId: number) =>
      database.selectObject({
        sql: 'SELECT x, y FROM tiles WHERE id = $tile_id;',
        bind: { $tile_id: tileId },
        schema: z.strictObject({ x: z.number(), y: z.number() }),
      });

    expect(movements).toStrictEqual([
      expect.objectContaining({
        id: eventId,
        originName: 'Return Origin',
        originCoordinates: coordinates(target.tileId),
        targetTileId: home.tileId,
        targetCoordinates: coordinates(home.tileId),
      }),
    ]);
  });

  test('movement categories agree with stats counts and earliest arrivals', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events' });

    const home = getTestVillage(database);
    const away = createTestVillage(database, 'Stats Target');

    const cases = [
      [
        createTroopMovementAttackEventMock,
        home,
        away,
        'offensiveMovementOutgoing',
      ],
      [
        createTroopMovementReinforcementsEventMock,
        away,
        home,
        'deploymentIncoming',
      ],
      [
        createTroopMovementRaidEventMock,
        away,
        home,
        'offensiveMovementIncoming',
      ],
      [
        createTroopMovementRelocationEventMock,
        home,
        away,
        'deploymentOutgoing',
      ],
      [
        createTroopMovementOasisOccupationEventMock,
        home,
        away,
        'offensiveMovementOutgoing',
      ],
      [createTroopMovementAdventureEventMock, home, away, 'adventure'],
      [
        createTroopMovementFindNewVillageEventMock,
        home,
        away,
        'findNewVillage',
      ],
      [createTroopMovementReturnEventMock, away, home, 'deploymentIncoming'],
    ] as const;

    const events = cases.map(([createMovement, origin, target], index) =>
      createMovement({
        villageId:
          createMovement === createTroopMovementReturnEventMock
            ? target.id
            : origin.id,
        originTileId: origin.tileId,
        targetTileId: target.tileId,
        startsAt: 1000,
        duration: (index + 1) * 500,
      }),
    );

    insertEvents(database, events);

    const path = { tileId: home.tileId };

    const movements = getVillageTroopMovements(
      database,
      createControllerArgs<'/tiles/:tileId/troop-movements'>({ path }),
    );

    expect(movements.map(({ category }) => category)).toStrictEqual(
      cases.map(([, , , category]) => category),
    );

    const stats = getVillageTroopMovementStats(
      database,
      createControllerArgs<'/tiles/:tileId/troop-movements/stats'>({ path }),
    );

    const categories = new Set(movements.map(({ category }) => category));

    expect(stats).toHaveLength(categories.size);

    for (const type of categories) {
      const matching = movements.filter(({ category }) => category === type);

      expect(stats).toContainEqual({
        type,
        count: matching.length,
        earliestResolvesAt: matching[0].resolvesAt,
      });
    }
  });

  test('cancelling a movement still sends troops home after the Rally Point is destroyed', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events' });

    vi.setSystemTime(new Date(1_000_000));

    const currentVillage = getTestVillage(database);
    const targetVillage = createTestVillage(database, 'Cancel Target');
    const eventId = insertEventFixture(
      database,
      createTroopMovementAttackEventMock({
        villageId: currentVillage.id,
        originTileId: currentVillage.tileId,
        targetTileId: targetVillage.tileId,
        startsAt: 970_000,
        duration: 120_000,
        troops: { LEGIONNAIRE: 3 },
      }),
    );

    setTestBuildingLevel(database, currentVillage.id, 'RALLY_POINT', 0, 39);

    cancelTroopMovement(
      database,
      createControllerArgs<'/troop-movements/:eventId', 'delete'>({
        path: { eventId },
      }),
    );

    const attackEventCount = database.selectValue({
      sql: "SELECT COUNT(*) FROM events WHERE type = 'troopMovementAttack'",
      schema: z.number(),
    });

    const returnEvent = database.selectObject({
      sql: `
        SELECT
          type,
          starts_at,
          duration,
          JSON_EXTRACT(meta, '$.originTileId') AS origin_tile_id,
          JSON_EXTRACT(meta, '$.targetTileId') AS target_tile_id,
          JSON_EXTRACT(meta, '$.originalMovementType') AS original_movement_type
        FROM events
        WHERE type = 'troopMovementReturn'
      `,
      schema: z.strictObject({
        type: z.string(),
        starts_at: z.number(),
        duration: z.number(),
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
        original_movement_type: z.string(),
      }),
    })!;

    expect(attackEventCount).toBe(0);
    expect(returnEvent.type).toBe('troopMovementReturn');
    expect(returnEvent.starts_at).toBe(1_000_000);
    expect(returnEvent.duration).toBe(30_000);
    expect(returnEvent.origin_tile_id).toBe(targetVillage.tileId);
    expect(returnEvent.target_tile_id).toBe(currentVillage.tileId);
    expect(returnEvent.original_movement_type).toBe('troopMovementAttack');
  });

  test('cancelTroopMovement should reject missing movement events', async () => {
    using database = await prepareTestDatabase();

    expect(() =>
      cancelTroopMovement(
        database,
        createControllerArgs<'/troop-movements/:eventId', 'delete'>({
          path: { eventId: 999_999 },
        }),
      ),
    ).toThrow('Movement event not found');
  });

  test('cancelTroopMovement should reject return movements', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events' });

    const currentVillage = getTestVillage(database);
    const targetVillage = createTestVillage(database, 'Return Target');
    const eventId = insertEventFixture(
      database,
      createTroopMovementReturnEventMock({
        villageId: currentVillage.id,
        originTileId: targetVillage.tileId,
        targetTileId: currentVillage.tileId,
        startsAt: 1000,
        duration: 500,
        originalMovementType: 'troopMovementAttack',
        troops: { LEGIONNAIRE: 3 },
      }),
    );

    expect(() =>
      cancelTroopMovement(
        database,
        createControllerArgs<'/troop-movements/:eventId', 'delete'>({
          path: { eventId },
        }),
      ),
    ).toThrow('Cannot cancel a return movement');
  });

  test('cancelTroopMovement should reject movements older than one minute', async () => {
    using database = await prepareTestDatabase();

    database.exec({ sql: 'DELETE FROM events' });

    vi.setSystemTime(new Date(1_000_000));

    const currentVillage = getTestVillage(database);
    const targetVillage = createTestVillage(database, 'Expired Target');
    const eventId = insertEventFixture(
      database,
      createTroopMovementAttackEventMock({
        villageId: currentVillage.id,
        originTileId: currentVillage.tileId,
        targetTileId: targetVillage.tileId,
        startsAt: 938_999,
        duration: 120_000,
        troops: { LEGIONNAIRE: 3 },
      }),
    );

    expect(() =>
      cancelTroopMovement(
        database,
        createControllerArgs<'/troop-movements/:eventId', 'delete'>({
          path: { eventId },
        }),
      ),
    ).toThrow('Movements can only be cancelled within 1 minute of dispatch');
  });
});

const dispatchMovement = (
  database: DbFacade,
  targetTileId: number,
  mission:
    | { type: 'troopMovementAnimalCapture'; troops: { HERO: number } }
    | {
        type: 'troopMovementScouting';
        troops: { ROMAN_SCOUT: number };
        scoutingTarget: 'resources' | 'defensiveStructures';
      },
) => {
  const home = getTestVillage(database);
  const body = { ...mission, originTileId: home.tileId, targetTileId };

  expect(
    validateTroopMovement(
      database,
      createControllerArgs<'/troop-movements/validate', 'post'>({ body }),
    ).errors,
  ).toEqual([]);

  createNewEvents(
    database,
    createControllerArgs<'/events', 'post'>({
      body: { ...body, villageId: home.id },
    }),
  );

  const id = database.selectValue({
    sql: 'SELECT id FROM events WHERE type = $type',
    bind: { $type: body.type },
    schema: z.number(),
  })!;

  resolveEvent(database, id, null);

  const movements = getVillageTroopMovements(
    database,
    createControllerArgs<'/tiles/:tileId/troop-movements'>({
      path: { tileId: home.tileId },
    }),
  );

  const returning = movements.find(
    ({ type }) => type === 'troopMovementReturn',
  )!;

  expect(returning).toBeDefined();

  return returning;
};

const resolveReturn = (
  database: DbFacade,
  id: number,
  unit: 'RAT' | 'ROMAN_SCOUT',
  sourceTileId?: number,
) => {
  const home = getTestVillage(database);

  resolveEvent(database, id, null);

  expect(
    database.selectValue({
      sql: `
        SELECT amount FROM troops
        JOIN unit_ids ON unit_ids.id = troops.unit_id
        WHERE tile_id = $tile AND source_tile_id = $source AND unit = $unit
      `,
      bind: {
        $tile: home.tileId,
        $source: sourceTileId ?? home.tileId,
        $unit: unit,
      },
      schema: z.number(),
    }),
  ).toBe(1);
};

const scout = (
  database: DbFacade,
  targetTileId: number,
  scoutingTarget: 'resources' | 'defensiveStructures',
) => {
  setTestIdleTroops(
    database,
    'ROMAN_SCOUT',
    1,
    getTestVillage(database).tileId,
  );

  const returning = dispatchMovement(database, targetTileId, {
    type: 'troopMovementScouting',
    troops: { ROMAN_SCOUT: 1 },
    scoutingTarget,
  });

  const listings = getTileReports(
    database,
    createControllerArgs<'/tiles/:tileId/reports'>({
      path: { tileId: targetTileId },
    }),
  );

  const reportId = listings.find(({ type }) => type === 'scouting')!.id;

  const report = getReport(
    database,
    createControllerArgs<'/reports/:reportId'>({ path: { reportId } }),
  );

  expect(report).toMatchObject({
    type: 'scouting',
    outcome: 'scoutAttackerNoLoss',
    scouting: {
      target: scoutingTarget,
      successful: true,
      attacker: {
        units: [{ unitId: 'ROMAN_SCOUT', amountBefore: 1, amountAfter: 1 }],
      },
    },
  });

  resolveReturn(database, returning.id, 'ROMAN_SCOUT');

  return report;
};

test('shows captured animals on the return trip and stations them as oasis reinforcements', async () => {
  using database = await prepareTestDatabase();

  const targetTileId = prepareTestOasisWithAnimals(database, 'RAT', 2);

  setTestIdleTroops(database, 'HERO', 1, getTestVillage(database).tileId);

  database.exec({
    sql: `
      INSERT OR REPLACE INTO hero_equipped_items (hero_id, slot, item_id, amount)
      SELECT id, 'consumable', $item, 1 FROM heroes WHERE player_id = $player
    `,
    bind: { $item: ANIMAL_CAGE_ITEM_ID, $player: PLAYER_ID },
  });

  const returning = dispatchMovement(database, targetTileId, {
    type: 'troopMovementAnimalCapture',
    troops: { HERO: 1 },
  });

  expect(returning).toMatchObject({
    capturedAnimals: [{ unitId: 'RAT', amount: 1 }],
  });

  resolveReturn(database, returning.id, 'RAT', targetTileId);
});

test('scouting oasis resources reports animals and resources', async () => {
  using database = await prepareTestDatabase();

  const report = scout(
    database,
    prepareTestOasisWithAnimals(database, 'RAT', 2),
    'resources',
  );

  expect(report).toMatchObject({
    summary: { targetName: 'Oasis' },
    scouting: {
      resources: expect.any(Array),
      defensiveStructures: [],
      defender: { tribe: 'nature', units: [{ unitId: 'RAT', amount: 2 }] },
    },
  });
});

test('scouting reports retain the oasis owner at each visit after abandonment', async () => {
  using database = await prepareTestDatabase();

  const tileId = prepareTestOasisWithAnimals(database, 'RAT', 2);
  const owner = database.selectObject({
    sql: `
      SELECT v.id, p.name, p.slug
      FROM villages v
      JOIN players p ON p.id = v.player_id
      WHERE p.id != $player
      LIMIT 1
    `,
    bind: { $player: PLAYER_ID },
    schema: z.object({ id: z.int(), name: z.string(), slug: z.string() }),
  })!;

  const setOwner = (villageId: number | null) => {
    database.exec({
      sql: 'UPDATE oasis SET village_id = $village WHERE tile_id = $tile',
      bind: { $village: villageId, $tile: tileId },
    });
  };

  const wild = scout(database, tileId, 'resources')!;

  setOwner(owner.id);

  expect(
    getReport(
      database,
      createControllerArgs<'/reports/:reportId'>({
        path: { reportId: wild.id },
      }),
    ),
  ).toMatchObject({
    summary: { targetPlayerName: 'Nature', targetPlayerSlug: '' },
    scouting: { defender: { tribe: 'nature' } },
  });

  const occupied = scout(database, tileId, 'defensiveStructures')!;

  setOwner(null);

  const listings = getTileReports(
    database,
    createControllerArgs<'/tiles/:tileId/reports'>({ path: { tileId } }),
  );

  expect(listings).toHaveLength(2);

  for (const [reportId, targetPlayerName, targetPlayerSlug] of [
    [wild.id, 'Nature', ''],
    [occupied.id, owner.name, owner.slug],
  ] as const) {
    const summary = { targetPlayerName, targetPlayerSlug };

    expect(listings.find(({ id }) => id === reportId)).toMatchObject({
      summary,
    });

    expect(
      getReport(
        database,
        createControllerArgs<'/reports/:reportId'>({ path: { reportId } }),
      ),
    ).toMatchObject({ summary });
  }
});

test('scouting village defenses reports the residence without resources', async () => {
  using database = await prepareTestDatabase();

  const village = createTestVillage(database, 'Scout target');
  setTestBuildingLevel(database, village.id, 'RESIDENCE', 7);

  const report = scout(database, village.tileId, 'defensiveStructures');

  expect(report).toMatchObject({
    scouting: {
      resources: null,
      defensiveStructures: expect.arrayContaining([
        { buildingId: 'RESIDENCE', level: 7 },
      ]),
    },
  });
});
