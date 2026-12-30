import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  getTestVillage,
  prepareTestDatabase,
  prepareTestOasisWithAnimals,
  setTestVillageResources,
  setTestWoundedTroopAmount,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import {
  createAnimalCageProductionEventMock,
  createBuildingConstructionEventMock,
  createBuildingDestructionEventMock,
  createBuildingLevelChangeEventMock,
  createGameEventMock,
  createGatherersHutGatheringTripEventMock,
  createHeroRevivalEventMock,
  createHuntersLodgeHuntEventMock,
  createResourceTransferEventMock,
  createTradeRouteEventMock,
  createTrapperCageProductionEventMock,
  createTroopMovementAttackEventMock,
  createTroopMovementReturnEventMock,
  createTroopTrainingEventMock,
  createUnitImprovementEventMock,
  createUnitResearchEventMock,
} from '@pillage-first/mocks/event';
import { buildingIdSchema } from '@pillage-first/types/models/building';
import { effectIdSchema } from '@pillage-first/types/models/effect';
import { villageSchema } from '@pillage-first/types/models/village';
import { insertEventFixture } from '../../../testing/event-resolver-helpers';
import { calculatePlayerCulturePointsProduction } from '../../../utils/culture-points';
import { insertEvents } from '../../../utils/insert-events';
import { applyOasisOccupation } from '../../../utils/oasis';
import { moveStationedTroops } from '../../../utils/reinforcements';
import { addTroops } from '../../../utils/troops';
import {
  baseEventRowSchema,
  mapEventRowToTypedEvent,
} from '../../../utils/zod/event-schemas';
import { resolveEvent } from '../../events/resolve-event';
import { getVillageResources } from '../../events/resolvers/__tests__/marketplace-helpers';
import {
  getReturnEvent,
  getTroopWheatProductionEffectValue,
  setTroopWheatProductionEffectValue,
} from '../../events/resolvers/__tests__/troop-movement-helpers';
import { getTrapperCageStats } from '../trapper-controllers';
import {
  abandonVillage,
  getGatherersHutExpeditions,
  getOccupiableOasisInRange,
  getVillageBySlug,
  rearrangeBuildingFields,
} from '../village-controllers';
import { createControllerArgs } from './utils/controller-args';

describe('village-controllers', () => {
  describe('abandonVillage', () => {
    const request = (villageId: number) =>
      createControllerArgs<'/villages/:villageId', 'delete'>({
        path: { villageId },
      });

    test('rejects the player’s only village', async () => {
      using database = await prepareTestDatabase();

      const { id } = getTestVillage(database);

      database.exec({
        sql: "INSERT OR IGNORE INTO unit_research (village_id, unit_id) SELECT $id, id FROM unit_ids WHERE unit = 'IMPERIAN'",
        bind: { $id: id },
      });

      insertEvents(database, [createUnitResearchEventMock({ villageId: id })]);

      expect(() => abandonVillage(database, request(id))).toThrow(
        'Cannot abandon your last village',
      );

      expect(
        database.selectValue({
          sql: "SELECT COUNT(*) FROM events WHERE village_id = $id AND type = 'unitResearch'",
          bind: { $id: id },
          schema: z.number(),
        }),
      ).toBe(1);

      expect(
        database.selectValue({
          sql: "SELECT COUNT(*) FROM unit_research WHERE village_id = $id AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'IMPERIAN')",
          bind: { $id: id },
          schema: z.number(),
        }),
      ).toBe(1);
    });

    test('rejects a village belonging to another player', async () => {
      using database = await prepareTestDatabase();

      createTestVillage(database, 'Second village');

      const id = database.selectValue({
        sql: 'SELECT id FROM villages WHERE player_id <> $player_id LIMIT 1',
        bind: { $player_id: PLAYER_ID },
        schema: villageSchema.shape.id,
      })!;

      expect(() => abandonVillage(database, request(id))).toThrow(
        'Village does not belong to player',
      );
    });

    test('removes only the abandoned village’s farm lists and target links', async () => {
      using database = await prepareTestDatabase();
      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Second village');

      const createList = (villageId: number, name: string) => {
        const id = database.selectValue({
          sql: 'INSERT INTO farm_lists (village_id, name) VALUES ($village, $name) RETURNING id',
          bind: { $village: villageId, $name: name },
          schema: z.number(),
        })!;
        database.exec({
          sql: 'INSERT INTO farm_list_tiles (farm_list_id, tile_id) VALUES ($list, $tile)',
          bind: { $list: id, $tile: target.tileId },
        });
        return id;
      };

      const kept = createList(home.id, 'Home');
      const first = createList(target.id, 'First');
      const second = createList(target.id, 'Second');

      abandonVillage(database, request(target.id));

      const bind = { $kept: kept, $first: first, $second: second };
      expect(
        database.selectObjects({
          sql: 'SELECT id FROM farm_lists WHERE id IN ($kept, $first, $second)',
          bind,
          schema: z.object({ id: z.number() }),
        }),
      ).toEqual([{ id: kept }]);
      expect(
        database.selectObjects({
          sql: 'SELECT farm_list_id, tile_id FROM farm_list_tiles WHERE farm_list_id IN ($kept, $first, $second)',
          bind,
          schema: z.object({ farm_list_id: z.number(), tile_id: z.number() }),
        }),
      ).toEqual([{ farm_list_id: kept, tile_id: target.tileId }]);
    });

    test('clears construction, demolition and scheduled upgrades only in the abandoned village', async () => {
      using database = await prepareTestDatabase();
      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Second village');

      for (const { id: villageId } of [home, target]) {
        insertEvents(database, [
          createBuildingConstructionEventMock({ villageId }),
          createBuildingLevelChangeEventMock({ villageId }),
          createBuildingDestructionEventMock({ villageId }),
        ]);
        database.exec({
          sql: `
            INSERT INTO scheduled_building_upgrades
              (building_id, village_id, building_field_id, level)
            SELECT id, $id, 19, 9 FROM building_ids WHERE building = 'MAIN_BUILDING'
          `,
          bind: { $id: villageId },
        });
      }

      abandonVillage(database, request(target.id));

      const queues = (id: number) =>
        database.selectObject({
          sql: `
            SELECT COUNT(*) AS active,
              (SELECT COUNT(*) FROM scheduled_building_upgrades WHERE village_id = $id) AS scheduled
            FROM events
            WHERE village_id = $id
              AND type IN ('buildingConstruction', 'buildingLevelChange', 'buildingDestruction')
          `,
          bind: { $id: id },
          schema: z.object({ active: z.number(), scheduled: z.number() }),
        });

      expect(queues(target.id)).toEqual({ active: 0, scheduled: 0 });
      expect(queues(home.id)).toEqual({ active: 3, scheduled: 1 });
    });

    test('returns incoming reinforcements even if the released oasis is reoccupied', async () => {
      using database = await prepareTestDatabase();
      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Second village', {
        resourceSite: { updatedAt: Date.now() },
      });
      const [released, kept] = database.selectValues({
        sql: 'SELECT DISTINCT tile_id FROM oasis WHERE village_id IS NULL LIMIT 2',
        schema: z.number(),
      });
      const occupy = (tile: number, owner: typeof target) =>
        applyOasisOccupation(database, owner.id, tile, Date.now(), {
          playerId: PLAYER_ID,
          originTileId: owner.tileId,
          ownerTileId: null,
        });
      occupy(released, target);
      occupy(kept, home);

      const reinforce = (targetTileId: number) =>
        createGameEventMock('troopMovementReinforcements', {
          villageId: home.id,
          originTileId: home.tileId,
          targetTileId,
          troops: { LEGIONNAIRE: 3 },
          duration: 60000,
        });
      const movement = reinforce(released);
      const incoming = insertEventFixture(database, movement);
      const unaffected = insertEventFixture(database, reinforce(kept));
      const stationed = (tile: number) =>
        database.selectValue({
          sql: `SELECT COALESCE(SUM(amount), 0) FROM troops
            WHERE tile_id = $tile AND source_tile_id = $home
              AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE')`,
          bind: { $tile: tile, $home: home.tileId },
          schema: z.number(),
        })!;
      const before = stationed(home.tileId);
      const upkeep = getTroopWheatProductionEffectValue(database, home.id);

      abandonVillage(database, request(target.id));
      occupy(released, home);
      resolveEvent(database, incoming, null);
      resolveEvent(database, unaffected, null);

      expect(stationed(released)).toBe(0);
      expect(stationed(kept)).toBe(3);
      const returning = getReturnEvent(database);
      expect(returning).toMatchObject({
        startsAt: movement.resolvesAt,
        villageId: home.id,
        originTileId: released,
        targetTileId: home.tileId,
        troops: movement.troops,
      });
      resolveEvent(database, returning.id, null);
      expect(stationed(home.tileId)).toBe(before + 3);
      expect(getTroopWheatProductionEffectValue(database, home.id)).toBe(
        upkeep,
      );
    });

    test('releases owned oases and returns only visiting troops to their home', async () => {
      using database = await prepareTestDatabase();
      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Second village', {
        resourceSite: { updatedAt: Date.now() },
      });
      const [first, second, kept] = database.selectValues({
        sql: 'SELECT tile_id FROM oasis WHERE village_id IS NULL AND bonus > 0 LIMIT 3',
        schema: z.number(),
      });

      for (const tile of [first, second, kept]) {
        const owner = tile === kept ? home : target;
        database.exec({
          sql: 'DELETE FROM troops WHERE tile_id = $tile',
          bind: { $tile: tile },
        });
        applyOasisOccupation(database, owner.id, tile, Date.now(), {
          playerId: PLAYER_ID,
          originTileId: owner.tileId,
          ownerTileId: null,
        });
      }

      addTroops(database, first, target.tileId, { LEGIONNAIRE: 2 });
      addTroops(database, first, home.tileId, { PRAETORIAN: 3 });
      const upkeep = getTroopWheatProductionEffectValue(database, home.id);

      abandonVillage(database, request(target.id));

      const bind = { $first: first, $second: second, $kept: kept };
      expect(
        database.selectValues({
          sql: 'SELECT tile_id FROM oasis WHERE tile_id IN ($first, $second, $kept) AND village_id IS NOT NULL',
          bind,
          schema: z.number(),
        }),
      ).toEqual([kept]);
      expect(
        database.selectValues({
          sql: `
            SELECT DISTINCT source_specifier FROM effects
            WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'oasis')
              AND source_specifier IN ($first, $second, $kept)
              AND tile_id IN ($home, $target)
          `,
          bind: { ...bind, $home: home.tileId, $target: target.tileId },
          schema: z.number(),
        }),
      ).toEqual([kept]);
      expect(
        database.selectValues({
          sql: `
            SELECT meta ->> '$.oasisTileId' FROM events
            WHERE type = 'oasisRepopulation' AND meta ->> '$.oasisTileId' IN ($first, $second, $kept)
          `,
          bind,
          schema: z.number(),
        }),
      ).toEqual(expect.arrayContaining([first, second]));
      expect(
        database.selectValue({
          sql: 'SELECT COUNT(*) FROM troops WHERE tile_id = $first',
          bind: { $first: first },
          schema: z.number(),
        }),
      ).toBe(0);
      expect(getReturnEvent(database)).toMatchObject({
        villageId: home.id,
        originTileId: first,
        targetTileId: home.tileId,
        troops: { PRAETORIAN: 3 },
      });
      expect(getTroopWheatProductionEffectValue(database, home.id)).toBe(
        upkeep,
      );
    });

    test('removes village quests at every stage and preserves global and other village quests', async () => {
      using database = await prepareTestDatabase();
      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Second village');
      const questIds = () =>
        database.selectValues({
          sql: 'SELECT id FROM quests WHERE player_id = $player ORDER BY id',
          bind: { $player: PLAYER_ID },
          schema: z.number(),
        });
      const original = questIds();

      database.exec({
        sql: `
          INSERT INTO quests (player_id, village_id, quest_id, completed_at, collected_at)
          SELECT player_id, $target, quest_id,
            CASE WHEN stage >= 2 THEN 100 END,
            CASE WHEN stage = 3 THEN 200 END
          FROM (
            SELECT player_id, quest_id, ROW_NUMBER() OVER (ORDER BY id) AS stage
            FROM quests WHERE village_id = $home LIMIT 3
          )
        `,
        bind: { $home: home.id, $target: target.id },
      });
      expect(questIds()).toHaveLength(original.length + 3);

      abandonVillage(database, request(target.id));

      expect(questIds()).toEqual(original);
    });

    test('clears only the abandoned village’s celebration and end time', async () => {
      using database = await prepareTestDatabase();
      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Second village');
      const endsAt = Date.now() + 60_000;

      database.exec({
        sql: `
          UPDATE villages SET celebration_type = 'large', celebration_ends_at = $endsAt
          WHERE id IN ($home, $target)
        `,
        bind: { $home: home.id, $target: target.id, $endsAt: endsAt },
      });

      abandonVillage(database, request(target.id));

      const celebration = (id: number) =>
        database.selectObject({
          sql: 'SELECT celebration_type AS type, celebration_ends_at AS endsAt FROM villages WHERE id = $id',
          bind: { $id: id },
          schema: z.object({
            type: z.string().nullable(),
            endsAt: z.number().nullable(),
          }),
        });

      expect(celebration(target.id)).toBeUndefined();
      expect(celebration(home.id)).toEqual({ type: 'large', endsAt });
    });

    test('clears Gatherer’s Hut progress only in the abandoned village', async () => {
      using database = await prepareTestDatabase();
      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Second village');
      const bind = { $home: home.id, $target: target.id };

      database.exec({
        sql: `
          INSERT INTO gatherers_hut_expeditions (village_id, completed)
          VALUES ($home, 5), ($target, 3)
          ON CONFLICT(village_id) DO UPDATE SET completed = excluded.completed
        `,
        bind,
      });

      abandonVillage(database, request(target.id));

      expect(
        database.selectObjects({
          sql: `
            SELECT village_id, completed FROM gatherers_hut_expeditions
            WHERE village_id IN ($home, $target)
          `,
          bind,
          schema: z.object({ village_id: z.number(), completed: z.number() }),
        }),
      ).toEqual([{ village_id: home.id, completed: 5 }]);
    });

    test('removes all bookmarks only from the abandoned village', async () => {
      using database = await prepareTestDatabase();
      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Second village');

      for (const { id } of [home, target]) {
        database.exec({
          sql: `
            INSERT INTO bookmarks (village_id, building_id, tab_name)
            SELECT $id, id, 'overview' FROM building_ids ORDER BY id LIMIT 2
          `,
          bind: { $id: id },
        });
      }

      abandonVillage(database, request(target.id));

      const countBookmarks = (id: number) =>
        database.selectValue({
          sql: 'SELECT COUNT(*) FROM bookmarks WHERE village_id = $id',
          bind: { $id: id },
          schema: z.number(),
        });

      expect(countBookmarks(target.id)).toBe(0);
      expect(countBookmarks(home.id)).toBe(2);
    });

    test('removes Academy research only from the abandoned village', async () => {
      using database = await prepareTestDatabase();

      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Second village');

      for (const { id } of [home, target]) {
        database.exec({
          sql: `
            INSERT OR IGNORE INTO unit_research (village_id, unit_id)
            SELECT $id, id FROM unit_ids WHERE unit IN ('IMPERIAN', 'PRAETORIAN')
          `,
          bind: { $id: id },
        });
      }

      const research = (id: number) =>
        database.selectValues({
          sql: 'SELECT unit_id FROM unit_research WHERE village_id = $id ORDER BY unit_id',
          bind: { $id: id },
          schema: z.number(),
        });

      const original = research(home.id);

      expect(original.length).toBeGreaterThanOrEqual(2);
      expect(research(target.id)).toHaveLength(2);

      abandonVillage(database, request(target.id));

      expect(research(target.id)).toEqual([]);
      expect(research(home.id)).toEqual(original);
    });

    test('cancels only the abandoned village’s pending Academy research', async () => {
      using database = await prepareTestDatabase();

      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Second village');

      insertEvents(database, [
        createUnitResearchEventMock({
          villageId: target.id,
          unitId: 'IMPERIAN',
        }),
        createUnitResearchEventMock({
          villageId: target.id,
          unitId: 'PRAETORIAN',
        }),
        createUnitResearchEventMock({ villageId: home.id, unitId: 'IMPERIAN' }),
      ]);

      abandonVillage(database, request(target.id));

      expect(
        database.selectValues({
          sql: "SELECT village_id FROM events WHERE type = 'unitResearch'",
          schema: villageSchema.shape.id,
        }),
      ).toEqual([home.id]);
    });

    test('cancels only the abandoned village’s Smithy queue and preserves completed improvements', async () => {
      using database = await prepareTestDatabase();

      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Second village');

      database.exec({
        sql: `
          INSERT INTO unit_improvements (player_id, unit_id, level)
          SELECT $player, id, 3 FROM unit_ids WHERE unit = 'IMPERIAN'
          ON CONFLICT(player_id, unit_id) DO UPDATE SET level = excluded.level
        `,
        bind: { $player: PLAYER_ID },
      });

      insertEvents(database, [
        createUnitImprovementEventMock({
          villageId: target.id,
          unitId: 'IMPERIAN',
        }),
        createUnitImprovementEventMock({
          villageId: target.id,
          unitId: 'PRAETORIAN',
        }),
        createUnitImprovementEventMock({
          villageId: home.id,
          unitId: 'LEGIONNAIRE',
        }),
      ]);

      abandonVillage(database, request(target.id));

      expect(
        database.selectValues({
          sql: "SELECT village_id FROM events WHERE type = 'unitImprovement'",
          schema: villageSchema.shape.id,
        }),
      ).toEqual([home.id]);

      expect(
        database.selectValue({
          sql: `
          SELECT level FROM unit_improvements
          WHERE player_id = $player AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'IMPERIAN')
        `,
          bind: { $player: PLAYER_ID },
          schema: z.number(),
        }),
      ).toBe(3);
    });

    test('cancels cage production and hunts only in the abandoned village', async () => {
      using database = await prepareTestDatabase();
      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Second village');

      for (const { id: villageId } of [home, target]) {
        insertEvents(database, [
          createAnimalCageProductionEventMock({ villageId }),
          createTrapperCageProductionEventMock({ villageId }),
          createHuntersLodgeHuntEventMock({ villageId }),
        ]);
      }

      abandonVillage(database, request(target.id));

      expect(
        database.selectObjects({
          sql: `
            SELECT type, village_id FROM events
            WHERE type IN ('animalCageProduction', 'trapperCageProduction', 'huntersLodgeHunt')
            ORDER BY type
          `,
          schema: z.object({
            type: z.string(),
            village_id: z.number().nullable(),
          }),
        }),
      ).toEqual([
        { type: 'animalCageProduction', village_id: home.id },
        { type: 'huntersLodgeHunt', village_id: home.id },
        { type: 'trapperCageProduction', village_id: home.id },
      ]);
    });

    test('cancels training and healing and clears completed training history', async () => {
      using database = await prepareTestDatabase();

      const target = getTestVillage(database);
      const other = createTestVillage(database, 'Second village');

      const training = createTroopTrainingEventMock({
        villageId: target.id,
        batchId: 'partially-trained',
        unitId: 'LEGIONNAIRE',
        buildingId: 'BARRACKS',
      });

      resolveEvent(database, insertEventFixture(database, training), null);

      insertEvents(database, [
        training,
        createTroopTrainingEventMock({
          villageId: target.id,
          batchId: 'healing',
          buildingId: 'HOSPITAL',
          unitId: 'LEGIONNAIRE',
        }),
        createTroopTrainingEventMock({
          villageId: target.id,
          batchId: 'spartan-healing',
          buildingId: 'ASCLEPEION',
          unitId: 'HOPLITE',
        }),
        createTroopTrainingEventMock({
          villageId: other.id,
          batchId: 'other-village',
        }),
      ]);

      abandonVillage(database, request(target.id));

      expect(
        database.selectValues({
          sql: "SELECT village_id FROM events WHERE type = 'troopTraining'",
          schema: villageSchema.shape.id,
        }),
      ).toEqual([other.id]);

      expect(
        database.selectValues({
          sql: 'SELECT amount FROM unit_training_history WHERE village_id = $id',
          bind: { $id: target.id },
          schema: z.number(),
        }),
      ).toEqual([]);
    });

    test('removes all wounded units only from the abandoned village', async () => {
      using database = await prepareTestDatabase();

      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Second village');
      const now = Date.now();

      setTestWoundedTroopAmount(database, target.id, 'LEGIONNAIRE', 5, now);
      setTestWoundedTroopAmount(database, target.id, 'IMPERIAN', 3, now);
      setTestWoundedTroopAmount(database, home.id, 'LEGIONNAIRE', 7, now);

      abandonVillage(database, request(target.id));

      const woundedAmounts = (id: number) =>
        database.selectValues({
          sql: 'SELECT amount FROM wounded_troops WHERE village_id = $id',
          bind: { $id: id },
          schema: z.number(),
        });

      expect(woundedAmounts(target.id)).toEqual([]);
      expect(woundedAmounts(home.id)).toEqual([7]);
    });

    test('deletes captured animals only on the abandoned tile without returning them', async () => {
      using database = await prepareTestDatabase();
      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Second village');
      const oasis = prepareTestOasisWithAnimals(database, 'RAT', 4);
      addTroops(database, target.tileId, oasis, { RAT: 2, BEAR: 1 });
      addTroops(database, home.tileId, oasis, { RAT: 3 });

      abandonVillage(database, request(target.id));

      const animalsAt = (tile: number) =>
        database.selectValues({
          sql: 'SELECT amount FROM troops WHERE tile_id = $tile AND source_tile_id = $oasis',
          bind: { $tile: tile, $oasis: oasis },
          schema: z.number(),
        });
      expect(animalsAt(target.tileId)).toEqual([]);
      expect(animalsAt(home.tileId)).toEqual([3]);
      expect(animalsAt(oasis)).toEqual([4]);
      expect(
        database.selectValue({
          sql: "SELECT COUNT(*) FROM events WHERE type = 'troopMovementReturn' AND meta ->> '$.originTileId' = $tile",
          bind: { $tile: target.tileId },
          schema: z.number(),
        }),
      ).toBe(0);
    });

    test('removes troops by origin and reduces upkeep where they were fed', async () => {
      using database = await prepareTestDatabase();

      const host = getTestVillage(database);
      const target = createTestVillage(database, 'Second village', {
        resourceSite: { updatedAt: Date.now() },
      });
      const oasis = prepareTestOasisWithAnimals(database, 'RAT', 4);

      addTroops(database, target.tileId, target.tileId, { LEGIONNAIRE: 5 });
      addTroops(database, oasis, target.tileId, { EQUITES_IMPERATORIS: 2 });
      addTroops(database, host.tileId, target.tileId, {
        LEGIONNAIRE: 2,
        EQUITES_IMPERATORIS: 1,
      });

      addTroops(database, target.tileId, host.tileId, {
        LEGIONNAIRE: 4,
        EQUITES_IMPERATORIS: 1,
      });

      // Home pays 5 for idle troops, 6 for oasis troops and 7 for incoming reinforcements.
      database.exec({
        sql: `
          INSERT INTO effects (effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
          SELECT effect_id, 18, type_id, scope_id, source_id, $target, source_specifier
          FROM effects WHERE tile_id = $host
            AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
            AND effect_id = (SELECT id FROM effect_ids WHERE effect = 'wheatProduction')
        `,
        bind: { $target: target.tileId, $host: host.tileId },
      });

      const hostUpkeep = getTroopWheatProductionEffectValue(database, host.id);
      setTroopWheatProductionEffectValue(database, host.id, hostUpkeep + 5);

      abandonVillage(database, request(target.id));

      expect(
        database.selectValue({
          sql: 'SELECT COUNT(*) FROM troops WHERE source_tile_id = $source',
          bind: { $source: target.tileId },
          schema: z.number(),
        }),
      ).toBe(0);

      expect(
        database.selectValues({
          sql: 'SELECT amount FROM troops WHERE tile_id IN ($target, $oasis) ORDER BY amount',
          bind: { $target: target.tileId, $oasis: oasis },
          schema: z.number(),
        }),
      ).toEqual([4]);

      expect(getReturnEvent(database)).toMatchObject({
        villageId: host.id,
        originTileId: target.tileId,
        targetTileId: host.tileId,
        troops: { LEGIONNAIRE: 4, EQUITES_IMPERATORIS: 1 },
      });

      expect(
        getTroopWheatProductionEffectValue(database, target.id),
      ).toBeUndefined();
      expect(getTroopWheatProductionEffectValue(database, host.id)).toBe(
        hostUpkeep + 7,
      );
    });

    test('cancels outbound and returning troops by home village and removes their upkeep', async () => {
      using database = await prepareTestDatabase();

      const home = getTestVillage(database);
      const other = createTestVillage(database, 'Second village');

      const outbound = {
        originTileId: home.tileId,
        targetTileId: other.tileId,
      };
      const inbound = { originTileId: other.tileId, targetTileId: home.tileId };

      database.exec({
        sql: 'DELETE FROM troops WHERE source_tile_id = $tile',
        bind: { $tile: home.tileId },
      });

      insertEvents(database, [
        createTroopMovementAttackEventMock({
          ...outbound,
          villageId: home.id,
          troops: { LEGIONNAIRE: 3 },
        }),
        createTroopMovementReturnEventMock({
          ...inbound,
          villageId: home.id,
          troops: { EQUITES_IMPERATORIS: 2 },
        }),
        createGatherersHutGatheringTripEventMock({
          villageId: home.id,
          troops: { LEGIONNAIRE: 2 },
        }),
        createTroopMovementAttackEventMock({
          ...inbound,
          villageId: other.id,
          troops: { LEGIONNAIRE: 1 },
        }),
        createTroopMovementReturnEventMock({
          ...outbound,
          villageId: other.id,
          troops: { LEGIONNAIRE: 1 },
        }),
      ]);

      setTroopWheatProductionEffectValue(database, home.id, 11);

      abandonVillage(database, request(home.id));

      expect(
        database.selectValues({
          sql: "SELECT village_id FROM events WHERE type IN ('troopMovementAttack', 'troopMovementReturn', 'gatherersHutGatheringTrip')",
          schema: z.number(),
        }),
      ).toEqual([other.id, other.id]);

      expect(
        getTroopWheatProductionEffectValue(database, home.id),
      ).toBeUndefined();
    });

    test('kills a hero stationed away and assigns the oldest remaining home', async () => {
      using database = await prepareTestDatabase();

      const home = getTestVillage(database);
      const oldest = createTestVillage(database, 'Second village');
      const host = createTestVillage(database, 'Third village');

      moveStationedTroops(
        database,
        { HERO: 1 },
        { tileId: home.tileId, sourceTileId: home.tileId },
        { tileId: host.tileId, sourceTileId: home.tileId },
      );

      database.exec({
        sql: 'UPDATE heroes SET health = 80, next_health_regeneration_at = 123, experience = 500 WHERE village_id = $home',
        bind: { $home: home.id },
      });

      abandonVillage(database, request(home.id));

      expect(
        database.selectObject({
          sql: 'SELECT health, village_id AS home, next_health_regeneration_at AS regen, experience FROM heroes WHERE player_id = $player',
          bind: { $player: PLAYER_ID },
          schema: z.object({
            health: z.number(),
            home: z.number(),
            regen: z.null(),
            experience: z.number(),
          }),
        }),
      ).toEqual({ health: 0, home: oldest.id, regen: null, experience: 500 });

      expect(
        database.selectValue({
          sql: "SELECT COUNT(*) FROM troops WHERE source_tile_id = $tile AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'HERO')",
          bind: { $tile: home.tileId },
          schema: z.number(),
        }),
      ).toBe(0);
    });

    test('cancels a pending revival when the dead hero loses their home', async () => {
      using database = await prepareTestDatabase();

      const home = getTestVillage(database);
      const other = createTestVillage(database, 'Second village');

      database.exec({
        sql: 'UPDATE heroes SET health = 0 WHERE village_id = $home',
        bind: { $home: home.id },
      });

      insertEvents(database, [
        createHeroRevivalEventMock({ villageId: other.id }),
      ]);

      abandonVillage(database, request(home.id));

      expect(
        database.selectValue({
          sql: "SELECT COUNT(*) FROM events WHERE type = 'heroRevival'",
          schema: z.number(),
        }),
      ).toBe(0);
    });

    test('returns each reinforcement group separately and keeps the visiting hero alive', async () => {
      using database = await prepareTestDatabase();

      const home = getTestVillage(database);
      const host = createTestVillage(database, 'Second village', {
        resourceSite: { updatedAt: Date.now() },
      });

      const other = createTestVillage(database, 'Third village', {
        resourceSite: { updatedAt: Date.now() },
      });

      addTroops(database, host.tileId, other.tileId, { LEGIONNAIRE: 2 });

      moveStationedTroops(
        database,
        { HERO: 1 },
        { tileId: home.tileId, sourceTileId: home.tileId },
        { tileId: host.tileId, sourceTileId: home.tileId },
      );

      abandonVillage(database, request(host.id));

      expect(
        database.selectObjects({
          sql: `SELECT village_id AS home, meta ->> '$.targetTileId' AS target, meta -> '$.troops' AS troops
              FROM events WHERE type = 'troopMovementReturn' ORDER BY village_id`,
          schema: z.object({
            home: z.number(),
            target: z.number(),
            troops: z.string().transform((value): unknown => JSON.parse(value)),
          }),
        }),
      ).toEqual([
        { home: home.id, target: home.tileId, troops: { HERO: 1 } },
        { home: other.id, target: other.tileId, troops: { LEGIONNAIRE: 2 } },
      ]);

      expect(
        database.selectValue({
          sql: 'SELECT health FROM heroes WHERE village_id = $home',
          bind: { $home: home.id },
          schema: z.number(),
        }),
      ).toBe(100);
    });

    test.each([
      'troopMovementReinforcements',
      'troopMovementRelocation',
      'troopMovementAttack',
      'troopMovementRaid',
      'troopMovementScouting',
    ] as const)(
      'returns %s on arrival even after resettlement without changing upkeep',
      async (type) => {
        using database = await prepareTestDatabase();

        const home = getTestVillage(database);
        const target = createTestVillage(database, 'Target');

        // Keep SQLite from reusing the abandoned village's ID.
        createTestVillage(database, 'Third village');

        const homeLegionnaires = () =>
          database.selectValue({
            sql: "SELECT COALESCE(SUM(amount), 0) FROM troops WHERE tile_id = $tile AND source_tile_id = $tile AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE')",
            bind: { $tile: home.tileId },
            schema: z.number(),
          });

        const before = homeLegionnaires()!;
        const upkeep = getTroopWheatProductionEffectValue(database, home.id);

        const movement = createGameEventMock(type, {
          villageId: home.id,
          originTileId: home.tileId,
          targetTileId: target.tileId,
          troops: { LEGIONNAIRE: 3 },
          duration: 60000,
          ...(type === 'troopMovementScouting'
            ? { scoutingTarget: 'resources' as const }
            : {}),
        });

        const id = insertEventFixture(database, movement);

        abandonVillage(database, request(target.id));

        expect(
          database.selectValue({
            sql: 'SELECT resolves_at FROM events WHERE id = $id AND type = $type',
            bind: { $id: id, $type: type },
            schema: z.number(),
          }),
        ).toBe(movement.resolvesAt);

        expect(getTroopWheatProductionEffectValue(database, home.id)).toBe(
          upkeep,
        );

        const replacement = createTestVillage(database, 'Replacement');

        expect(replacement.tileId).toBe(target.tileId);
        expect(replacement.id).not.toBe(target.id);

        resolveEvent(database, id, null);

        const returning = getReturnEvent(database);

        expect(returning).toMatchObject({
          originalMovementType: type,
          startsAt: movement.resolvesAt,
          villageId: home.id,
          originTileId: target.tileId,
          targetTileId: home.tileId,
          troops: movement.troops,
        });
        expect(returning.duration).toBeGreaterThan(0);
        expect(getTroopWheatProductionEffectValue(database, home.id)).toBe(
          upkeep,
        );
        expect(homeLegionnaires()).toBe(before);

        resolveEvent(database, returning.id, null);

        expect(homeLegionnaires()).toBe(before + 3);
        expect(getTroopWheatProductionEffectValue(database, home.id)).toBe(
          upkeep,
        );
      },
    );

    test('removes prisoners from the abandoned home across villages and stops their upkeep', async () => {
      using database = await prepareTestDatabase();

      const home = getTestVillage(database);
      const first = createTestVillage(database, 'First prison');
      const second = createTestVillage(database, 'Second prison');

      database.exec({
        sql: 'DELETE FROM troops WHERE source_tile_id = $tile',
        bind: { $tile: home.tileId },
      });

      database.exec({
        sql: `
          INSERT INTO trapper_cages (village_id, source_village_id, unit_id)
          SELECT $first, $home, id FROM unit_ids WHERE unit IN ('LEGIONNAIRE', 'EQUITES_IMPERATORIS')
          UNION ALL SELECT $second, $home, id FROM unit_ids WHERE unit = 'LEGIONNAIRE'
          UNION ALL SELECT $first, $second, id FROM unit_ids WHERE unit = 'LEGIONNAIRE'
        `,
        bind: { $first: first.id, $second: second.id, $home: home.id },
      });

      setTroopWheatProductionEffectValue(database, home.id, 5);

      abandonVillage(database, request(home.id));

      expect(
        getTroopWheatProductionEffectValue(database, home.id),
      ).toBeUndefined();

      expect(
        database.selectObjects({
          sql: `
          SELECT village_id AS prison, COUNT(*) AS total,
            COUNT(*) FILTER (WHERE unit_id IS NULL AND source_village_id IS NULL) AS free,
            COUNT(*) FILTER (WHERE unit_id IS NOT NULL AND source_village_id = $second) AS retained
          FROM trapper_cages GROUP BY village_id ORDER BY village_id
        `,
          bind: { $second: second.id },
          schema: z.object({
            prison: z.number(),
            total: z.number(),
            free: z.number(),
            retained: z.number(),
          }),
        }),
      ).toEqual([
        { prison: first.id, total: 3, free: 2, retained: 1 },
        { prison: second.id, total: 1, free: 1, retained: 0 },
      ]);

      expect(
        database.selectValue({
          sql: "SELECT COUNT(*) FROM events WHERE type = 'troopMovementReturn'",
          schema: z.number(),
        }),
      ).toBe(0);
    });

    test('frees prisoners by home village without charging their wheat twice', async () => {
      using database = await prepareTestDatabase();

      const home = getTestVillage(database);
      const prison = createTestVillage(database, 'Prison');
      const other = createTestVillage(database, 'Other home');

      database.exec({
        sql: `
          INSERT INTO trapper_cages (village_id, source_village_id, unit_id)
          SELECT $prison, $home, id FROM unit_ids WHERE unit IN ('LEGIONNAIRE', 'EQUITES_IMPERATORIS')
          UNION ALL SELECT $prison, $home, id FROM unit_ids WHERE unit = 'LEGIONNAIRE'
          UNION ALL SELECT $prison, $other, id FROM unit_ids WHERE unit = 'IMPERIAN'
          UNION ALL SELECT $prison, NULL, id FROM unit_ids WHERE unit = 'IMPERIAN'
          UNION ALL SELECT $other, $home, id FROM unit_ids WHERE unit = 'LEGIONNAIRE'
        `,
        bind: { $prison: prison.id, $home: home.id, $other: other.id },
      });

      const upkeep = getTroopWheatProductionEffectValue(database, home.id) + 6;
      setTroopWheatProductionEffectValue(database, home.id, upkeep);

      abandonVillage(database, request(prison.id));

      expect(
        database.selectValues({
          sql: 'SELECT village_id FROM trapper_cages WHERE unit_id IS NOT NULL OR source_village_id IS NOT NULL',
          schema: z.number(),
        }),
      ).toEqual([other.id]);

      const returns = database
        .selectObjects({
          sql: `SELECT id, type, starts_at, duration, resolves_at, village_id, meta
          FROM events WHERE type = 'troopMovementReturn' ORDER BY village_id`,
          schema: baseEventRowSchema,
        })
        .map(mapEventRowToTypedEvent);

      expect(returns).toMatchObject([
        {
          villageId: home.id,
          originTileId: prison.tileId,
          targetTileId: home.tileId,
          troops: { LEGIONNAIRE: 2, EQUITES_IMPERATORIS: 1 },
        },
        {
          villageId: other.id,
          originTileId: prison.tileId,
          targetTileId: other.tileId,
          troops: { IMPERIAN: 1 },
        },
      ]);

      expect(getTroopWheatProductionEffectValue(database, home.id)).toBe(
        upkeep,
      );

      for (const event of returns) {
        resolveEvent(database, event.id, null);
      }

      expect(getTroopWheatProductionEffectValue(database, home.id)).toBe(
        upkeep,
      );

      expect(
        database.selectValue({
          sql: "SELECT amount FROM troops WHERE tile_id = $tile AND source_tile_id = $tile AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'IMPERIAN')",
          bind: { $tile: other.tileId },
          schema: z.number(),
        }),
      ).toBe(1);
    });

    test('deletes incoming and outgoing trade routes and only their schedules', async () => {
      using database = await prepareTestDatabase();

      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Abandoned village');
      const other = createTestVillage(database, 'Other village');

      const addRoute = (from: number, to: number, paused = false) => {
        const id = database.selectValue({
          sql: `
            INSERT INTO trade_routes (village_id, target_village_id, resources, interval, starts_at, paused)
            VALUES ($from, $to, '{}', 3600000, $start, $paused) RETURNING id
          `,
          bind: {
            $from: from,
            $to: to,
            $start: Date.now(),
            $paused: Number(paused),
          },
          schema: z.number(),
        })!;

        if (!paused) {
          insertEvents(database, [
            createTradeRouteEventMock({ villageId: from, tradeRouteId: id }),
          ]);
        }

        return id;
      };

      addRoute(home.id, target.id);
      addRoute(target.id, other.id);
      addRoute(other.id, target.id, true);

      const retained = addRoute(home.id, other.id);

      abandonVillage(database, request(target.id));

      expect(
        database.selectValues({
          sql: 'SELECT id FROM trade_routes',
          schema: z.number(),
        }),
      ).toEqual([retained]);

      expect(
        database.selectValues({
          sql: "SELECT meta ->> '$.tradeRouteId' FROM events WHERE type = 'tradeRoute'",
          schema: z.number(),
        }),
      ).toEqual([retained]);
    });

    test('stops merchant repeats in both directions without interrupting active journeys', async () => {
      using database = await prepareTestDatabase();

      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Abandoned village');
      const other = createTestVillage(database, 'Other village');

      const transfer = (
        from: typeof target,
        to: typeof target,
        returning = false,
      ) =>
        createResourceTransferEventMock({
          villageId: from.id,
          targetVillageId: returning ? from.id : to.id,
          originTileId: returning ? to.tileId : from.tileId,
          targetTileId: returning ? from.tileId : to.tileId,
          repeatRemaining: 2,
          duration: 60000,
          ...(returning && {
            resources: { wood: 0, clay: 0, iron: 0, wheat: 0 },
          }),
        });

      insertEvents(database, [
        transfer(home, target),
        transfer(target, home),
        transfer(home, target, true),
        transfer(target, home, true),
        transfer(home, other),
      ]);

      const transfers = () =>
        database
          .selectObjects({
            sql: `SELECT id, type, starts_at, duration, resolves_at, village_id, meta
              FROM events WHERE type = 'resourceTransfer' ORDER BY id`,
            schema: baseEventRowSchema,
          })
          .map(mapEventRowToTypedEvent);

      const before = transfers();

      abandonVillage(database, request(target.id));

      expect(transfers()).toEqual([
        { ...before[0], repeatRemaining: 0, onArrival: 'returnWithCargo' },
        {
          ...before[1],
          villageId: null,
          repeatRemaining: 0,
          onArrival: 'deliverAndDisband',
        },
        { ...before[2], repeatRemaining: 0 },
        {
          ...before[3],
          villageId: null,
          repeatRemaining: 0,
          onArrival: 'disband',
        },
        before[4],
      ]);
    });

    test.each(['destination', 'home'] as const)(
      'handles a merchant delivery after its %s is abandoned and resettled',
      async (endpoint) => {
        using database = await prepareTestDatabase();

        const survivor = getTestVillage(database);
        const abandoned = createTestVillage(database, 'Abandoned');

        const refund = endpoint === 'destination';
        const from = refund ? survivor : abandoned;
        const to = refund ? abandoned : survivor;
        const startsAt = Date.now();
        const duration = 5000;
        const initial = { wood: 100, clay: 100, iron: 100, wheat: 100 };

        setTestVillageResources(
          database,
          survivor.tileId,
          initial,
          startsAt + (refund ? 2 : 1) * duration,
        );

        const transfer = createResourceTransferEventMock({
          villageId: from.id,
          targetVillageId: to.id,
          originTileId: from.tileId,
          targetTileId: to.tileId,
          resources: { wood: 10, clay: 20, iron: 30, wheat: 40 },
          startsAt,
          duration,
          repeatRemaining: 2,
        });

        const id = insertEventFixture(database, transfer);

        abandonVillage(database, request(abandoned.id));

        const replacement = createTestVillage(database, 'Replacement', {
          resourceSite: { resources: initial, updatedAt: startsAt },
        });

        expect(replacement.tileId).toBe(abandoned.tileId);

        resolveEvent(database, id, null);

        if (refund) {
          expect(getVillageResources(database, survivor.tileId)).toEqual(
            initial,
          );

          const row = database.selectObject({
            sql: "SELECT id, type, starts_at, duration, resolves_at, village_id, meta FROM events WHERE type = 'resourceTransfer'",
            schema: baseEventRowSchema,
          })!;

          expect(mapEventRowToTypedEvent(row)).toMatchObject({
            villageId: survivor.id,
            targetVillageId: survivor.id,
            originTileId: abandoned.tileId,
            targetTileId: survivor.tileId,
            resources: transfer.resources,
            startsAt: transfer.resolvesAt,
            duration,
            repeatRemaining: 0,
          });

          resolveEvent(database, row.id, null);
        }

        expect(getVillageResources(database, survivor.tileId)).toEqual({
          wood: 110,
          clay: 120,
          iron: 130,
          wheat: 140,
        });
        expect(getVillageResources(database, replacement.tileId)).toEqual(
          initial,
        );
        expect(
          database.selectValue({
            sql: "SELECT COUNT(*) FROM events WHERE type = 'resourceTransfer'",
            schema: z.number(),
          }),
        ).toBe(0);
      },
    );

    test.each(['home', 'destination'] as const)(
      'disbands merchants when both villages are abandoned, %s first',
      async (first) => {
        using database = await prepareTestDatabase();
        const home = createTestVillage(database, 'Merchant home');
        const target = createTestVillage(database, 'Merchant target');

        const id = insertEventFixture(
          database,
          createResourceTransferEventMock({
            villageId: home.id,
            originTileId: home.tileId,
            targetVillageId: target.id,
            targetTileId: target.tileId,
          }),
        );

        const villages = first === 'home' ? [home, target] : [target, home];

        for (const village of villages) {
          abandonVillage(database, request(village.id));
        }
        expect(
          database.selectValue({
            sql: "SELECT meta ->> '$.onArrival' FROM events WHERE id = $id",
            bind: { $id: id },
            schema: z.string(),
          }),
        ).toBe('disband');
        resolveEvent(database, id, null);
        expect(
          database.selectValue({
            sql: "SELECT COUNT(*) FROM events WHERE type = 'resourceTransfer'",
            schema: z.number(),
          }),
        ).toBe(0);
      },
    );

    test('credits accrued culture points and removes only the abandoned village’s fields, resources and effects', async () => {
      using database = await prepareTestDatabase();
      const target = getTestVillage(database);
      createTestVillage(database, 'Second village');
      const bind = { $village: target.id, $tile: target.tileId };
      const counts = () =>
        database.selectObject({
          sql: `
            SELECT
              (SELECT COUNT(*) FROM building_fields WHERE village_id = $village) AS fields,
              (SELECT COUNT(*) FROM resource_sites WHERE tile_id = $tile) AS sites,
              (SELECT COUNT(*) FROM effects WHERE tile_id = $tile) AS effects,
              (SELECT COUNT(*) FROM building_fields WHERE village_id <> $village) AS otherFields,
              (SELECT COUNT(*) FROM resource_sites WHERE tile_id <> $tile) AS otherSites,
              (SELECT COUNT(*) FROM effects WHERE tile_id IS NOT $tile) AS otherEffects
          `,
          bind,
          schema: z.record(z.string(), z.number()),
        })!;
      const before = counts();
      expect(before.fields).toBeGreaterThan(0);
      expect(before.sites).toBe(1);
      expect(before.effects).toBeGreaterThan(0);

      const production = calculatePlayerCulturePointsProduction(database);
      expect(production).toBeGreaterThan(0);
      database.exec({
        sql: 'UPDATE culture_points SET culture_points = 0, culture_points_updated_at = $start WHERE player_id = $player',
        bind: { $start: Date.now() - 86_400_000, $player: PLAYER_ID },
      });

      abandonVillage(database, request(target.id));

      expect(counts()).toEqual({ ...before, fields: 0, sites: 0, effects: 0 });
      expect(
        database.selectValue({
          sql: 'SELECT culture_points FROM culture_points WHERE player_id = $player',
          bind: { $player: PLAYER_ID },
          schema: z.number(),
        }),
      ).toBeCloseTo(production);
    });

    test('removes only the abandoned village’s history', async () => {
      using database = await prepareTestDatabase();
      const home = getTestVillage(database);
      const target = createTestVillage(database, 'Second village');

      for (const { id } of [home, target]) {
        const bind = { $id: id };
        database.exec({
          sql: `INSERT INTO building_level_change_history
            (village_id, field_id, building_id, previous_level, new_level, timestamp)
            SELECT $id, 19, id, 1, 2, 100 FROM building_ids WHERE building = 'MAIN_BUILDING'`,
          bind,
        });
        database.exec({
          sql: `INSERT INTO scheduled_building_construction_cancellation_history
            (village_id, field_id, building_id, level, timestamp)
            SELECT $id, 19, id, 3, 101 FROM building_ids WHERE building = 'MAIN_BUILDING'`,
          bind,
        });
        database.exec({
          sql: `INSERT INTO unit_training_history
            (village_id, batch_id, unit_id, building_id, amount, timestamp)
            SELECT $id, 'batch-' || $id, u.id, b.id, 5, 102
            FROM unit_ids u CROSS JOIN building_ids b
            WHERE u.unit = 'LEGIONNAIRE' AND b.building = 'BARRACKS'`,
          bind,
        });
      }

      const history = (id: number) =>
        database.selectValues({
          sql: `
            SELECT timestamp FROM building_level_change_history WHERE village_id = $id
            UNION ALL
            SELECT timestamp FROM scheduled_building_construction_cancellation_history WHERE village_id = $id
            UNION ALL
            SELECT timestamp FROM unit_training_history WHERE village_id = $id
            ORDER BY timestamp
          `,
          bind: { $id: id },
          schema: z.number(),
        });
      const kept = history(home.id);
      expect(history(target.id)).toEqual([100, 101, 102]);

      abandonVillage(database, request(target.id));

      expect(history(target.id)).toEqual([]);
      expect(history(home.id)).toEqual(kept);
    });

    test('deletes the abandoned village record', async () => {
      using database = await prepareTestDatabase();

      const { id } = createTestVillage(database, 'Second village');

      abandonVillage(database, request(id));

      expect(
        database.selectValue({
          sql: 'SELECT COUNT(*) FROM villages WHERE id = $id',
          bind: { $id: id },
          schema: z.number(),
        }),
      ).toBe(0);
    });
  });

  test('getVillageBySlug should return village details by slug', async () => {
    using database = await prepareTestDatabase();

    const village = database.selectValue({
      sql: 'SELECT slug FROM villages WHERE slug IS NOT NULL ORDER BY id LIMIT 1',
      schema: villageSchema.shape.slug,
    })!;

    const result = getVillageBySlug(
      database,
      createControllerArgs<'/villages/:villageSlug'>({
        path: { villageSlug: village },
      }),
    );

    expect(result.slug).toBe(village);
    expect(result.buildingFields).toContainEqual(
      expect.objectContaining({ id: 1 }),
    );
  });

  test('getOccupiableOasisInRange should return occupiable oasis in range', async () => {
    using database = await prepareTestDatabase();

    const villageId = database.selectValue({
      sql: 'SELECT id FROM villages LIMIT 1',
      schema: villageSchema.shape.id,
    })!;

    const oases = getOccupiableOasisInRange(
      database,
      createControllerArgs<'/villages/:villageId/occupiable-oasis'>({
        path: { villageId },
      }),
    );

    expect(oases.length).toBeGreaterThan(0);
    expect(oases[0].oasis.id).toBeTypeOf('number');
    expect(oases[0].oasis.coordinates.x).toBeTypeOf('number');
    expect(oases[0].oasis.coordinates.y).toBeTypeOf('number');
  });

  test('getGatherersHutExpeditions should return completed expedition count', async () => {
    using database = await prepareTestDatabase();

    const villageId = database.selectValue({
      sql: 'SELECT id FROM villages LIMIT 1',
      schema: villageSchema.shape.id,
    })!;

    const result = getGatherersHutExpeditions(
      database,
      createControllerArgs<'/villages/:villageId/gatherers-hut/expeditions'>({
        path: { villageId },
      }),
    );

    expect(result.completed).toBe(0);
  });

  test('getTrapperCageStats should return village cage totals', async () => {
    using database = await prepareTestDatabase();

    const villageId = database.selectValue({
      sql: 'SELECT id FROM villages LIMIT 1',
      schema: villageSchema.shape.id,
    })!;

    database.exec({
      sql: `
        INSERT INTO trapper_cages (village_id, unit_id)
        VALUES
          ($village_id, NULL),
          ($village_id, NULL),
          ($village_id, (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'));
      `,
      bind: {
        $village_id: villageId,
      },
    });

    const stats = getTrapperCageStats(
      database,
      createControllerArgs<'/villages/:villageId/trapper-cages'>({
        path: { villageId },
      }),
    );

    expect(stats).toStrictEqual({
      total: 3,
      free: 2,
      occupied: 1,
    });
  });

  describe(rearrangeBuildingFields, () => {
    test.each([12, 13, 20])(
      'preserves levels when rotating %i occupied fields',
      async (count) => {
        using database = await prepareTestDatabase();

        const villageId = database.selectValue({
          sql: 'SELECT id FROM villages LIMIT 1',
          schema: villageSchema.shape.id,
        })!;

        database.exec({
          sql: 'DELETE FROM building_fields WHERE village_id = $village AND field_id BETWEEN 19 AND 38',
          bind: { $village: villageId },
        });

        for (let i = 0; i < count; i += 1) {
          database.exec({
            sql: `INSERT INTO building_fields (village_id, field_id, building_id, level)
            SELECT $village, $field, id, $level FROM building_ids WHERE building = 'WAREHOUSE'`,
            bind: { $village: villageId, $field: 19 + i, $level: i + 1 },
          });
        }

        const body = [
          ...Array.from({ length: count }, (_, i) => ({
            buildingFieldId: 19 + i,
            buildingId: 'WAREHOUSE' as const,
            sourceBuildingFieldId: 19 + ((i + 1) % count),
          })),
          ...Array.from({ length: 22 - count }, (_, i) => ({
            buildingFieldId: 19 + count + i,
            buildingId: null,
            sourceBuildingFieldId: null,
          })),
        ];

        const rearrange = () =>
          rearrangeBuildingFields(
            database,
            createControllerArgs<
              '/villages/:villageId/building-fields',
              'patch'
            >({
              path: { villageId },
              body,
            }),
          );

        body[0].sourceBuildingFieldId = null;

        expect(rearrange).toThrow('Invalid rearranged building source field');

        body[0].sourceBuildingFieldId = 20;

        rearrange();

        expect(
          database.selectValues({
            sql: 'SELECT level FROM building_fields WHERE village_id = $village AND field_id BETWEEN 19 AND 38 ORDER BY field_id',
            bind: { $village: villageId },
            schema: z.number(),
          }),
        ).toStrictEqual(
          Array.from({ length: count }, (_, i) => ((i + 1) % count) + 1),
        );
      },
    );

    test('should swap two occupied building fields and update events', async () => {
      using database = await prepareTestDatabase();

      const villageId = database.selectValue({
        sql: 'SELECT id FROM villages LIMIT 1',
        schema: villageSchema.shape.id,
      })!;

      const fieldId1 = 19;
      const fieldId2 = 20;

      // Seed data
      database.exec({
        sql: "INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level) VALUES ($v, $f, (SELECT id FROM building_ids WHERE building = 'MAIN_BUILDING'), 1)",
        bind: { $v: villageId, $f: fieldId1 },
      });

      database.exec({
        sql: "INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level) VALUES ($v, $f, (SELECT id FROM building_ids WHERE building = 'BARRACKS'), 2)",
        bind: { $v: villageId, $f: fieldId2 },
      });

      // Seed event
      insertEvents(database, [
        createBuildingLevelChangeEventMock({
          villageId,
          startsAt: 100,
          duration: 100,
          buildingFieldId: fieldId1,
          buildingId: 'MAIN_BUILDING',
          level: 2,
          previousLevel: 1,
        }),
      ]);

      rearrangeBuildingFields(
        database,
        createControllerArgs<'/villages/:villageId/building-fields', 'patch'>({
          path: { villageId },
          body: [
            {
              buildingFieldId: fieldId1,
              buildingId: 'BARRACKS',
              sourceBuildingFieldId: fieldId2,
            },
            {
              buildingFieldId: fieldId2,
              buildingId: 'MAIN_BUILDING',
              sourceBuildingFieldId: fieldId1,
            },
          ],
        }),
      );

      const bf1 = database.selectValue({
        sql: 'SELECT bi.building AS building_id FROM building_fields bf JOIN building_ids bi ON bi.id = bf.building_id WHERE bf.village_id = $v AND bf.field_id = $f',
        bind: { $v: villageId, $f: fieldId1 },
        schema: buildingIdSchema,
      })!;

      const bf2 = database.selectValue({
        sql: 'SELECT bi.building AS building_id FROM building_fields bf JOIN building_ids bi ON bi.id = bf.building_id WHERE bf.village_id = $v AND bf.field_id = $f',
        bind: { $v: villageId, $f: fieldId2 },
        schema: buildingIdSchema,
      })!;

      expect(bf1).toBe('BARRACKS');
      expect(bf2).toBe('MAIN_BUILDING');

      const event = database.selectObject({
        sql: 'SELECT * FROM events WHERE village_id = $v',
        bind: { $v: villageId },
        schema: baseEventRowSchema.transform(mapEventRowToTypedEvent),
      });

      expect(event).toMatchObject({ buildingFieldId: fieldId2 });
    });

    test('should move building effects when rearranging occupied building fields', async () => {
      using database = await prepareTestDatabase();

      const villageId = database.selectValue({
        sql: 'SELECT id FROM villages LIMIT 1',
        schema: villageSchema.shape.id,
      })!;

      database.exec({
        sql: `
          INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level)
          VALUES
            ($v, 19, (SELECT id FROM building_ids WHERE building = 'WAREHOUSE'), 3),
            ($v, 20, (SELECT id FROM building_ids WHERE building = 'BARRACKS'), 2);
        `,
        bind: { $v: villageId },
      });

      database.exec({
        sql: `
          DELETE
          FROM effects
          WHERE
            tile_id = (SELECT tile_id FROM villages WHERE id = $v)
            AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'building')
            AND source_specifier IN (19, 20);
        `,
        bind: { $v: villageId },
      });

      database.exec({
        sql: `
          INSERT INTO effects (effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
          VALUES
            ((SELECT id FROM effect_ids WHERE effect = 'warehouseCapacity'), 1500, 1, 2, 1, (SELECT tile_id FROM villages WHERE id = $v), 19),
            ((SELECT id FROM effect_ids WHERE effect = 'barracksTrainingDuration'), 0.9091, 2, 2, 1, (SELECT tile_id FROM villages WHERE id = $v), 20);
        `,
        bind: { $v: villageId },
      });

      rearrangeBuildingFields(
        database,
        createControllerArgs<'/villages/:villageId/building-fields', 'patch'>({
          path: { villageId },
          body: [
            {
              buildingFieldId: 19,
              buildingId: 'BARRACKS',
              sourceBuildingFieldId: 20,
            },
            {
              buildingFieldId: 20,
              buildingId: 'WAREHOUSE',
              sourceBuildingFieldId: 19,
            },
          ],
        }),
      );

      const effects = database.selectObjects({
        sql: `
          SELECT ei.effect, e.source_specifier
          FROM effects e
          JOIN effect_ids ei ON ei.id = e.effect_id
          WHERE
            e.tile_id = (SELECT tile_id FROM villages WHERE id = $v)
            AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'building')
            AND e.source_specifier IN (19, 20)
            AND ei.effect IN ('warehouseCapacity', 'barracksTrainingDuration')
          ORDER BY ei.effect;
        `,
        bind: { $v: villageId },
        schema: z.strictObject({
          effect: effectIdSchema,
          source_specifier: z.number(),
        }),
      });

      expect(effects).toStrictEqual([
        {
          effect: 'barracksTrainingDuration',
          source_specifier: 19,
        },
        {
          effect: 'warehouseCapacity',
          source_specifier: 20,
        },
      ]);
    });

    test('should update active events and scheduled upgrades when rearranging fields', async () => {
      using database = await prepareTestDatabase();

      const villageId = database.selectValue({
        sql: 'SELECT id FROM villages LIMIT 1',
        schema: villageSchema.shape.id,
      })!;

      const eventStartsAt = 123_456_789;

      const buildingEvents = [
        createBuildingConstructionEventMock,
        createBuildingLevelChangeEventMock,
        createBuildingDestructionEventMock,
      ];

      database.exec({
        sql: "INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level) VALUES ($v, 19, (SELECT id FROM building_ids WHERE building = 'MAIN_BUILDING'), 7)",
        bind: { $v: villageId },
      });

      insertEvents(
        database,
        buildingEvents.map((createEvent, index) =>
          createEvent({
            villageId,
            startsAt: eventStartsAt + index,
            duration: 100,
            buildingFieldId: 19,
            buildingId: 'MAIN_BUILDING',
            level: 8,
            previousLevel: 7,
          }),
        ),
      );

      database.exec({
        sql: `
          INSERT INTO scheduled_building_upgrades
            (building_id, village_id, building_field_id, level)
          VALUES (
            (SELECT id FROM building_ids WHERE building = 'MAIN_BUILDING'),
            $v,
            19,
            9
          );
        `,
        bind: { $v: villageId },
      });

      rearrangeBuildingFields(
        database,
        createControllerArgs<'/villages/:villageId/building-fields', 'patch'>({
          path: { villageId },
          body: [
            {
              buildingFieldId: 19,
              buildingId: null,
              sourceBuildingFieldId: null,
            },
            {
              buildingFieldId: 25,
              buildingId: 'MAIN_BUILDING',
              sourceBuildingFieldId: 19,
            },
          ],
        }),
      );

      const events = database.selectObjects({
        sql: 'SELECT * FROM events WHERE starts_at BETWEEN $starts_at AND $ends_at ORDER BY type',
        bind: {
          $starts_at: eventStartsAt,
          $ends_at: eventStartsAt + buildingEvents.length - 1,
        },
        schema: baseEventRowSchema.transform(mapEventRowToTypedEvent),
      });

      expect(events).toHaveLength(buildingEvents.length);

      for (const event of events) {
        expect(event).toMatchObject({
          buildingFieldId: 25,
          buildingId: 'MAIN_BUILDING',
        });
      }

      expect(
        database.selectValue({
          sql: `
            SELECT building_field_id
            FROM scheduled_building_upgrades
            WHERE village_id = $v;
          `,
          bind: { $v: villageId },
          schema: z.number(),
        }),
      ).toBe(25);
    });

    test('should not update events for other event types, other villages, null targets, or unmatched buildings', async () => {
      using database = await prepareTestDatabase();

      const villageIds = database.selectValues({
        sql: 'SELECT id FROM villages ORDER BY id LIMIT 2',
        schema: villageSchema.shape.id,
      });

      const [villageId, otherVillageId] = villageIds;
      const eventStartsAt = 223_456_789;

      database.exec({
        sql: "INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level) VALUES ($v, 19, (SELECT id FROM building_ids WHERE building = 'MAIN_BUILDING'), 7)",
        bind: { $v: villageId },
      });

      database.exec({
        sql: "INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level) VALUES ($v, 20, (SELECT id FROM building_ids WHERE building = 'BARRACKS'), 3)",
        bind: { $v: villageId },
      });

      const base = { villageId, duration: 100, level: 2, previousLevel: 1 };

      const eventsToInsert = [
        // Unrelated event metadata must survive a building move.
        {
          ...createTroopTrainingEventMock({
            villageId,
            startsAt: eventStartsAt,
            duration: 100,
          }),
          buildingFieldId: 19,
        },
        createBuildingLevelChangeEventMock({
          ...base,
          villageId: otherVillageId,
          startsAt: eventStartsAt + 1,
          buildingFieldId: 19,
        }),
        createBuildingConstructionEventMock({
          ...base,
          startsAt: eventStartsAt + 2,
          buildingFieldId: 20,
          buildingId: 'BARRACKS',
        }),
        createBuildingDestructionEventMock({
          ...base,
          startsAt: eventStartsAt + 3,
          buildingFieldId: 21,
          buildingId: 'ACADEMY',
        }),
      ];

      insertEvents(database, eventsToInsert);

      rearrangeBuildingFields(
        database,
        createControllerArgs<'/villages/:villageId/building-fields', 'patch'>({
          path: { villageId },
          body: [
            {
              buildingFieldId: 19,
              buildingId: null,
              sourceBuildingFieldId: null,
            },
            {
              buildingFieldId: 20,
              buildingId: null,
              sourceBuildingFieldId: null,
            },
            {
              buildingFieldId: 25,
              buildingId: 'MAIN_BUILDING',
              sourceBuildingFieldId: 19,
            },
          ],
        }),
      );

      const events = database.selectObjects({
        sql: 'SELECT * FROM events WHERE starts_at BETWEEN $starts_at AND $ends_at ORDER BY starts_at',
        bind: {
          $starts_at: eventStartsAt,
          $ends_at: eventStartsAt + eventsToInsert.length - 1,
        },
        schema: baseEventRowSchema.transform(mapEventRowToTypedEvent),
      });

      expect(events).toHaveLength(eventsToInsert.length);

      expect(events[0]).toMatchObject({ buildingFieldId: 19 });

      expect(events[1]).toMatchObject({ buildingFieldId: 19 });
      expect(events[1].villageId).toBe(otherVillageId);

      expect(events[2]).toMatchObject({ buildingFieldId: 20 });
      expect(events[3]).toMatchObject({ buildingFieldId: 21 });
    });

    test('should move building to empty field', async () => {
      using database = await prepareTestDatabase();

      const villageId = database.selectValue({
        sql: 'SELECT id FROM villages LIMIT 1',
        schema: villageSchema.shape.id,
      })!;

      const fieldId1 = 19;
      const fieldId2 = 21;

      database.exec({
        sql: "INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level) VALUES ($v, $f, (SELECT id FROM building_ids WHERE building = 'MAIN_BUILDING'), 1)",
        bind: { $v: villageId, $f: fieldId1 },
      });

      rearrangeBuildingFields(
        database,
        createControllerArgs<'/villages/:villageId/building-fields', 'patch'>({
          path: { villageId },
          body: [
            {
              buildingFieldId: fieldId1,
              buildingId: null,
              sourceBuildingFieldId: null,
            },
            {
              buildingFieldId: fieldId2,
              buildingId: 'MAIN_BUILDING',
              sourceBuildingFieldId: fieldId1,
            },
          ],
        }),
      );

      const bf1 = database.selectValue({
        sql: 'SELECT bi.building AS building_id FROM building_fields bf JOIN building_ids bi ON bi.id = bf.building_id WHERE bf.village_id = $v AND bf.field_id = $f',
        bind: { $v: villageId, $f: fieldId1 },
        schema: buildingIdSchema,
      });

      const bf2 = database.selectValue({
        sql: 'SELECT bi.building AS building_id FROM building_fields bf JOIN building_ids bi ON bi.id = bf.building_id WHERE bf.village_id = $v AND bf.field_id = $f',
        bind: { $v: villageId, $f: fieldId2 },
        schema: buildingIdSchema,
      })!;

      expect(bf1).toBeUndefined();
      expect(bf2).toBe('MAIN_BUILDING');
    });

    test('should not modify non-swappable fields', async () => {
      using database = await prepareTestDatabase();

      const villageId = database.selectValue({
        sql: 'SELECT id FROM villages LIMIT 1',
        schema: villageSchema.shape.id,
      })!;

      database.exec({
        sql: "INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level) VALUES ($v, 39, (SELECT id FROM building_ids WHERE building = 'RALLY_POINT'), 5)",
        bind: { $v: villageId },
      });

      rearrangeBuildingFields(
        database,
        createControllerArgs<'/villages/:villageId/building-fields', 'patch'>({
          path: { villageId },
          body: [
            {
              buildingFieldId: 39,
              buildingId: null,
              sourceBuildingFieldId: null,
            },
            {
              buildingFieldId: 19,
              buildingId: null,
              sourceBuildingFieldId: null,
            },
          ],
        }),
      );

      const specialField = database.selectObject({
        sql: 'SELECT bi.building AS building_id, bf.level FROM building_fields bf JOIN building_ids bi ON bi.id = bf.building_id WHERE bf.village_id = $v AND bf.field_id = 39',
        bind: { $v: villageId },
        schema: z.strictObject({
          building_id: buildingIdSchema,
          level: z.number(),
        }),
      })!;

      expect(specialField.building_id).toBe('RALLY_POINT');
      expect(specialField.level).toBe(5);
    });

    test('should keep unaffected swappable fields when updates include null', async () => {
      using database = await prepareTestDatabase();

      const villageId = database.selectValue({
        sql: 'SELECT id FROM villages LIMIT 1',
        schema: villageSchema.shape.id,
      })!;

      database.exec({
        sql: "INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level) VALUES ($v, 19, (SELECT id FROM building_ids WHERE building = 'MAIN_BUILDING'), 10)",
        bind: { $v: villageId },
      });

      database.exec({
        sql: "INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level) VALUES ($v, 20, (SELECT id FROM building_ids WHERE building = 'BARRACKS'), 7)",
        bind: { $v: villageId },
      });

      rearrangeBuildingFields(
        database,
        createControllerArgs<'/villages/:villageId/building-fields', 'patch'>({
          path: { villageId },
          body: [
            {
              buildingFieldId: 21,
              buildingId: null,
              sourceBuildingFieldId: null,
            },
            {
              buildingFieldId: 20,
              buildingId: 'BARRACKS',
              sourceBuildingFieldId: 20,
            },
          ],
        }),
      );

      const field19 = database.selectObject({
        sql: 'SELECT bi.building AS building_id, bf.level FROM building_fields bf JOIN building_ids bi ON bi.id = bf.building_id WHERE bf.village_id = $v AND bf.field_id = 19',
        bind: { $v: villageId },
        schema: z.strictObject({
          building_id: buildingIdSchema,
          level: z.number(),
        }),
      })!;

      const field20 = database.selectObject({
        sql: 'SELECT bi.building AS building_id, bf.level FROM building_fields bf JOIN building_ids bi ON bi.id = bf.building_id WHERE bf.village_id = $v AND bf.field_id = 20',
        bind: { $v: villageId },
        schema: z.strictObject({
          building_id: buildingIdSchema,
          level: z.number(),
        }),
      })!;

      const field21 = database.selectValue({
        sql: 'SELECT bi.building AS building_id FROM building_fields bf JOIN building_ids bi ON bi.id = bf.building_id WHERE bf.village_id = $v AND bf.field_id = 21',
        bind: { $v: villageId },
        schema: buildingIdSchema,
      });

      expect(field19.building_id).toBe('MAIN_BUILDING');
      expect(field19.level).toBe(10);

      expect(field20.building_id).toBe('BARRACKS');
      expect(field20.level).toBe(7);

      expect(field21).toBeUndefined();
    });

    test('should ignore updates outside range 19-38 for both fields and events', async () => {
      using database = await prepareTestDatabase();

      const villageId = database.selectValue({
        sql: 'SELECT id FROM villages LIMIT 1',
        schema: villageSchema.shape.id,
      })!;

      database.exec({
        sql: "INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level) VALUES ($v, 18, (SELECT id FROM building_ids WHERE building = 'WOODCUTTER'), 9)",
        bind: { $v: villageId },
      });

      database.exec({
        sql: "INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level) VALUES ($v, 39, (SELECT id FROM building_ids WHERE building = 'RALLY_POINT'), 3)",
        bind: { $v: villageId },
      });

      insertEvents(database, [
        createBuildingLevelChangeEventMock({
          villageId,
          startsAt: 100,
          duration: 100,
          buildingFieldId: 18,
          buildingId: 'WOODCUTTER',
          level: 10,
          previousLevel: 9,
        }),
      ]);

      rearrangeBuildingFields(
        database,
        createControllerArgs<'/villages/:villageId/building-fields', 'patch'>({
          path: { villageId },
          body: [
            {
              buildingFieldId: 18,
              buildingId: 'CLAY_PIT',
              sourceBuildingFieldId: 18,
            },
            {
              buildingFieldId: 39,
              buildingId: null,
              sourceBuildingFieldId: null,
            },
            {
              buildingFieldId: 40,
              buildingId: 'RALLY_POINT',
              sourceBuildingFieldId: 40,
            },
          ],
        }),
      );

      const field18 = database.selectObject({
        sql: 'SELECT bi.building AS building_id, bf.level FROM building_fields bf JOIN building_ids bi ON bi.id = bf.building_id WHERE bf.village_id = $v AND bf.field_id = 18',
        bind: { $v: villageId },
        schema: z.strictObject({
          building_id: buildingIdSchema,
          level: z.number(),
        }),
      })!;

      const field39 = database.selectObject({
        sql: 'SELECT bi.building AS building_id, bf.level FROM building_fields bf JOIN building_ids bi ON bi.id = bf.building_id WHERE bf.village_id = $v AND bf.field_id = 39',
        bind: { $v: villageId },
        schema: z.strictObject({
          building_id: buildingIdSchema,
          level: z.number(),
        }),
      })!;

      const event = database.selectObject({
        sql: 'SELECT * FROM events WHERE village_id = $v',
        bind: { $v: villageId },
        schema: baseEventRowSchema.transform(mapEventRowToTypedEvent),
      })!;

      expect(field18.building_id).toBe('WOODCUTTER');
      expect(field18.level).toBe(9);

      expect(field39.building_id).toBe('RALLY_POINT');
      expect(field39.level).toBe(3);

      expect(event).toMatchObject({ buildingFieldId: 18 });
    });

    test('should preserve level when moving building between swappable boundary fields', async () => {
      using database = await prepareTestDatabase();

      const villageId = database.selectValue({
        sql: 'SELECT id FROM villages LIMIT 1',
        schema: villageSchema.shape.id,
      })!;

      database.exec({
        sql: "INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level) VALUES ($v, 19, (SELECT id FROM building_ids WHERE building = 'MAIN_BUILDING'), 13)",
        bind: { $v: villageId },
      });

      rearrangeBuildingFields(
        database,
        createControllerArgs<'/villages/:villageId/building-fields', 'patch'>({
          path: { villageId },
          body: [
            {
              buildingFieldId: 19,
              buildingId: null,
              sourceBuildingFieldId: null,
            },
            {
              buildingFieldId: 38,
              buildingId: 'MAIN_BUILDING',
              sourceBuildingFieldId: 19,
            },
          ],
        }),
      );

      const field19 = database.selectValue({
        sql: 'SELECT bi.building AS building_id FROM building_fields bf JOIN building_ids bi ON bi.id = bf.building_id WHERE bf.village_id = $v AND bf.field_id = 19',
        bind: { $v: villageId },
        schema: buildingIdSchema,
      });

      const field38 = database.selectObject({
        sql: 'SELECT bi.building AS building_id, bf.level FROM building_fields bf JOIN building_ids bi ON bi.id = bf.building_id WHERE bf.village_id = $v AND bf.field_id = 38',
        bind: { $v: villageId },
        schema: z.strictObject({
          building_id: buildingIdSchema,
          level: z.number(),
        }),
      })!;

      expect(field19).toBeUndefined();

      expect(field38.building_id).toBe('MAIN_BUILDING');
      expect(field38.level).toBe(13);
    });

    test('should preserve levels when rearranging multiple buildings of the same type', async () => {
      using database = await prepareTestDatabase();

      const villageId = database.selectValue({
        sql: 'SELECT id FROM villages LIMIT 1',
        schema: villageSchema.shape.id,
      })!;

      const eventStartsAt = 345_678_901;

      database.exec({
        sql: `
          INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level)
          VALUES
            ($v, 19, (SELECT id FROM building_ids WHERE building = 'GRANARY'), 4),
            ($v, 20, (SELECT id FROM building_ids WHERE building = 'GRANARY'), 11),
            ($v, 21, (SELECT id FROM building_ids WHERE building = 'WAREHOUSE'), 6);
        `,
        bind: { $v: villageId },
      });

      insertEvents(database, [
        createBuildingLevelChangeEventMock({
          villageId,
          startsAt: eventStartsAt,
          duration: 100,
          buildingFieldId: 20,
          buildingId: 'GRANARY',
          level: 12,
          previousLevel: 11,
        }),
      ]);

      rearrangeBuildingFields(
        database,
        createControllerArgs<'/villages/:villageId/building-fields', 'patch'>({
          path: { villageId },
          body: [
            {
              buildingFieldId: 19,
              buildingId: null,
              sourceBuildingFieldId: null,
            },
            {
              buildingFieldId: 20,
              buildingId: 'WAREHOUSE',
              sourceBuildingFieldId: 21,
            },
            {
              buildingFieldId: 21,
              buildingId: 'GRANARY',
              sourceBuildingFieldId: 20,
            },
            {
              buildingFieldId: 22,
              buildingId: 'GRANARY',
              sourceBuildingFieldId: 19,
            },
          ],
        }),
      );

      const fields = database.selectObjects({
        sql: `
          SELECT bf.field_id, bi.building AS building_id, bf.level
          FROM building_fields bf
          JOIN building_ids bi ON bi.id = bf.building_id
          WHERE bf.village_id = $v AND bf.field_id IN (19, 20, 21, 22)
          ORDER BY bf.field_id;
        `,
        bind: { $v: villageId },
        schema: z.strictObject({
          field_id: z.number(),
          building_id: buildingIdSchema,
          level: z.number(),
        }),
      });

      expect(fields).toStrictEqual([
        {
          field_id: 20,
          building_id: 'WAREHOUSE',
          level: 6,
        },
        {
          field_id: 21,
          building_id: 'GRANARY',
          level: 11,
        },
        {
          field_id: 22,
          building_id: 'GRANARY',
          level: 4,
        },
      ]);

      const event = database.selectObject({
        sql: 'SELECT * FROM events WHERE village_id = $v AND starts_at = $starts_at',
        bind: { $v: villageId, $starts_at: eventStartsAt },
        schema: baseEventRowSchema.transform(mapEventRowToTypedEvent),
      })!;

      expect(event).toMatchObject({
        buildingFieldId: 21,
        buildingId: 'GRANARY',
      });
    });

    test('should preserve effects when rearranging multiple buildings of the same type', async () => {
      using database = await prepareTestDatabase();

      const villageId = database.selectValue({
        sql: 'SELECT id FROM villages LIMIT 1',
        schema: villageSchema.shape.id,
      })!;

      database.exec({
        sql: `
          INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level)
          VALUES
            ($v, 19, (SELECT id FROM building_ids WHERE building = 'GRANARY'), 4),
            ($v, 20, (SELECT id FROM building_ids WHERE building = 'GRANARY'), 11),
            ($v, 21, (SELECT id FROM building_ids WHERE building = 'WAREHOUSE'), 6);
        `,
        bind: { $v: villageId },
      });

      database.exec({
        sql: `
          DELETE
          FROM effects
          WHERE
            tile_id = (SELECT tile_id FROM villages WHERE id = $v)
            AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'building')
            AND source_specifier IN (19, 20, 21, 22);
        `,
        bind: { $v: villageId },
      });

      database.exec({
        sql: `
          INSERT INTO effects (effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
          VALUES
            ((SELECT id FROM effect_ids WHERE effect = 'granaryCapacity'), 4000, 1, 2, 1, (SELECT tile_id FROM villages WHERE id = $v), 19),
            ((SELECT id FROM effect_ids WHERE effect = 'granaryCapacity'), 11000, 1, 2, 1, (SELECT tile_id FROM villages WHERE id = $v), 20),
            ((SELECT id FROM effect_ids WHERE effect = 'warehouseCapacity'), 6000, 1, 2, 1, (SELECT tile_id FROM villages WHERE id = $v), 21);
        `,
        bind: { $v: villageId },
      });

      rearrangeBuildingFields(
        database,
        createControllerArgs<'/villages/:villageId/building-fields', 'patch'>({
          path: { villageId },
          body: [
            {
              buildingFieldId: 19,
              buildingId: null,
              sourceBuildingFieldId: null,
            },
            {
              buildingFieldId: 20,
              buildingId: 'WAREHOUSE',
              sourceBuildingFieldId: 21,
            },
            {
              buildingFieldId: 21,
              buildingId: 'GRANARY',
              sourceBuildingFieldId: 20,
            },
            {
              buildingFieldId: 22,
              buildingId: 'GRANARY',
              sourceBuildingFieldId: 19,
            },
          ],
        }),
      );

      const effects = database.selectObjects({
        sql: `
          SELECT ei.effect, e.value, e.source_specifier
          FROM effects e
          JOIN effect_ids ei ON ei.id = e.effect_id
          WHERE
            e.tile_id = (SELECT tile_id FROM villages WHERE id = $v)
            AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'building')
            AND e.source_specifier IN (20, 21, 22)
            AND e.value IN (4000, 6000, 11000)
          ORDER BY e.value;
        `,
        bind: { $v: villageId },
        schema: z.strictObject({
          effect: effectIdSchema,
          value: z.number(),
          source_specifier: z.number(),
        }),
      });

      expect(effects).toStrictEqual([
        {
          effect: 'granaryCapacity',
          value: 4000,
          source_specifier: 22,
        },
        {
          effect: 'warehouseCapacity',
          value: 6000,
          source_specifier: 20,
        },
        {
          effect: 'granaryCapacity',
          value: 11_000,
          source_specifier: 21,
        },
      ]);
    });

    test('should reject source field that does not match the target building', async () => {
      using database = await prepareTestDatabase();

      const villageId = database.selectValue({
        sql: 'SELECT id FROM villages LIMIT 1',
        schema: villageSchema.shape.id,
      })!;

      database.exec({
        sql: `
          INSERT OR REPLACE INTO building_fields (village_id, field_id, building_id, level)
          VALUES
            ($v, 19, (SELECT id FROM building_ids WHERE building = 'GRANARY'), 4),
            ($v, 20, (SELECT id FROM building_ids WHERE building = 'WAREHOUSE'), 6);
        `,
        bind: { $v: villageId },
      });

      expect(() =>
        rearrangeBuildingFields(
          database,
          createControllerArgs<'/villages/:villageId/building-fields', 'patch'>(
            {
              path: { villageId },
              body: [
                {
                  buildingFieldId: 19,
                  buildingId: null,
                  sourceBuildingFieldId: null,
                },
                {
                  buildingFieldId: 21,
                  buildingId: 'GRANARY',
                  sourceBuildingFieldId: 20,
                },
              ],
            },
          ),
        ),
      ).toThrow('Invalid rearranged building source field');
    });
  });
});
