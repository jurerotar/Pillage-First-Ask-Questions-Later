import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  prepareTestDatabase,
  setTestBuildingLevel,
  setTestDeveloperSetting,
  setTestIdleTroops,
} from '@pillage-first/api/testing';
import {
  calculateGatherersHutPartySize,
  GATHERERS_HUT_RESOURCES_PER_UNIT,
} from '@pillage-first/game-assets/utils/gatherers-hut';
import { createGatherersHutGatheringTripEventMock } from '@pillage-first/mocks/event';
import type { Troop } from '@pillage-first/types/models/troop';
import { villageSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { createEvents } from '../create-event';
import { getCreationRules, insertTestEvents } from './event-resolver-helpers';

const getVillageTileId = (database: DbFacade, villageId: number): number => {
  return database.selectValue({
    sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
    bind: {
      $village_id: villageId,
    },
    schema: villageSchema.shape.tileId,
  })!;
};

describe('gatherers hut events', () => {
  test('party size follows the gatherers hut growth curve', () => {
    expect(GATHERERS_HUT_RESOURCES_PER_UNIT).toBe(4);

    const targetPartySizes = [
      14, 17, 19, 23, 27, 32, 38, 46, 55, 67, 81, 98, 120, 147, 180, 220, 271,
      334, 412, 508,
    ];

    const generatedPartySizes = Array.from({ length: 20 }, (_, index) =>
      calculateGatherersHutPartySize(index + 1),
    );

    expect(generatedPartySizes[0]).toBe(targetPartySizes[0]);
    expect(generatedPartySizes.at(-1)).toBe(targetPartySizes.at(-1));
    expect(
      generatedPartySizes.every((partySize, index) => {
        return Math.abs(partySize - targetPartySizes[index]) <= 1;
      }),
    ).toBe(true);
  });

  test("gatherersHutGatheringTrip - returns an error if Gatherer's Hut does not exist", async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops: [
            {
              unitId: 'PHALANX',
              amount: 1,
              tileId: villageTileId,
              sourceTileId: villageTileId,
            },
          ],
        }),
      ).validate(Date.now()),
    ).toStrictEqual(["Gatherer's Hut does not exist"]);
  });

  test('gatherersHutGatheringTrip - should enforce party size by hut level', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 1);
    setTestIdleTroops(database, 'PHALANX', 15, villageTileId);

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops: [
            {
              unitId: 'PHALANX',
              amount: 15,
              tileId: villageTileId,
              sourceTileId: villageTileId,
            },
          ],
        }),
      ).validate(Date.now()),
    ).toStrictEqual(["Gatherer's Hut party size exceeded"]);
  });

  test('gatherersHutGatheringTrip - should require idle home troops', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 1);

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops: [
            {
              unitId: 'PHALANX',
              amount: 1,
              tileId: villageTileId,
              sourceTileId: villageTileId + 1,
            },
          ],
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Gathering trips can only include idle home troops']);
  });

  test("gatherersHutGatheringTrip - should require troops from player's tribe", async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 1);
    setTestIdleTroops(database, 'LEGIONNAIRE', 1, villageTileId);

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops: [
            {
              unitId: 'LEGIONNAIRE',
              amount: 1,
              tileId: villageTileId,
              sourceTileId: villageTileId,
            },
          ],
        }),
      ).validate(Date.now()),
    ).toStrictEqual([
      "Gathering trips can only include troops from player's tribe",
    ]);
  });

  test('gatherersHutGatheringTrip - should reject hero', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 1);

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops: [
            {
              unitId: 'HERO',
              amount: 1,
              tileId: villageTileId,
              sourceTileId: villageTileId,
            },
          ],
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Gathering trips can only include regular troops']);
  });

  test('gatherersHutGatheringTrip - should require enough idle troops', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 1);
    setTestIdleTroops(database, 'PHALANX', 1, villageTileId);

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops: [
            {
              unitId: 'PHALANX',
              amount: 2,
              tileId: villageTileId,
              sourceTileId: villageTileId,
            },
          ],
        }),
      ).validate(Date.now()),
    ).toStrictEqual(['Not enough idle troops available']);
  });

  test.each(['available', 'insufficient', 'missing'] as const)(
    'gatherersHutGatheringTrip - aggregates duplicate units with %s home troops',
    async (availability) => {
      using database = await prepareTestDatabase();

      const villageId = 1;
      const tileId = getVillageTileId(database, villageId);

      setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 20);
      setTestIdleTroops(
        database,
        'PHALANX',
        availability === 'insufficient' ? 1 : 2,
        tileId,
      );

      setTestIdleTroops(database, 'SWORDSMAN', 1, tileId);

      if (availability === 'missing') {
        database.exec({
          sql: `
            DELETE FROM troops
            WHERE
              tile_id = $tile_id
              AND source_tile_id = $tile_id
              AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'SWORDSMAN')
          `,
          bind: { $tile_id: tileId },
        });
      }

      const validate = () =>
        getCreationRules(
          database,
          createGatherersHutGatheringTripEventMock({
            villageId,
            troops: [
              { unitId: 'PHALANX', amount: 1, tileId, sourceTileId: tileId },
              { unitId: 'PHALANX', amount: 1, tileId, sourceTileId: tileId },
              {
                unitId: 'SWORDSMAN',
                amount: 1,
                tileId,
                sourceTileId: tileId,
              },
            ],
          }),
        ).validate(Date.now());

      if (availability === 'available') {
        expect(validate()).toStrictEqual([]);
      } else {
        expect(validate()).toStrictEqual(['Not enough idle troops available']);
      }
    },
  );

  test('gatherersHutGatheringTrip - should allow one trip at a time', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestBuildingLevel(database, villageId, 'GATHERERS_HUT', 1);
    setTestIdleTroops(database, 'PHALANX', 10, villageTileId);

    const troops = [
      {
        unitId: 'PHALANX',
        amount: 1,
        tileId: villageTileId,
        sourceTileId: villageTileId,
      },
    ] satisfies Troop[];

    createEvents<'gatherersHutGatheringTrip'>(database, {
      type: 'gatherersHutGatheringTrip',
      villageId,
      troops,
    });

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops,
        }),
      ).validate(Date.now()),
    ).toStrictEqual(["Gatherer's Hut is busy"]);
  });

  test('gatherersHutGatheringTrip - should remove troops when created', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestIdleTroops(database, 'PHALANX', 10, villageTileId);

    insertTestEvents(database, [
      createGatherersHutGatheringTripEventMock({
        villageId,
        troops: [
          {
            unitId: 'PHALANX',
            amount: 4,
            tileId: villageTileId,
            sourceTileId: villageTileId,
          },
        ],
      }),
    ]);

    const remainingTroops = database.selectValue({
      sql: `
        SELECT amount
        FROM troops
        WHERE
          unit_id = (SELECT id FROM unit_ids WHERE unit = 'PHALANX')
          AND tile_id = $tile_id
          AND source_tile_id = $tile_id;
      `,
      bind: {
        $tile_id: villageTileId,
      },
      schema: z.number(),
    })!;

    expect(remainingTroops).toBe(6);
  });

  test('gatherersHutGatheringTrip - should use 48 to 72 minute duration range', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);
    const now = 1_000_000;

    vi.useFakeTimers();
    vi.setSystemTime(now);

    const duration = getCreationRules(
      database,
      createGatherersHutGatheringTripEventMock({
        villageId,
        startsAt: now,
        troops: [
          {
            unitId: 'PHALANX',
            amount: 1,
            tileId: villageTileId,
            sourceTileId: villageTileId,
          },
        ],
      }),
    ).duration(Date.now());

    expect(duration).toBeGreaterThanOrEqual(48 * 60_000);
    expect(duration).toBeLessThanOrEqual(72 * 60_000);

    vi.useRealTimers();
  });

  test('gatherersHutGatheringTrip - should lock duration to completed trip count', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    const event = createGatherersHutGatheringTripEventMock({
      villageId,
      startsAt: 1_000_000,
      troops: [
        {
          unitId: 'PHALANX',
          amount: 1,
          tileId: villageTileId,
          sourceTileId: villageTileId,
        },
      ],
    });

    const retriedEvent = createGatherersHutGatheringTripEventMock({
      villageId,
      startsAt: 2_000_000,
      troops: event.troops,
    });

    expect(getCreationRules(database, retriedEvent).duration(Date.now())).toBe(
      getCreationRules(database, event).duration(Date.now()),
    );
  });

  test('gatherersHutGatheringTrip - should return zero duration if instant unit travel enabled', async () => {
    using database = await prepareTestDatabase();
    const villageId = 1;
    const villageTileId = getVillageTileId(database, villageId);

    setTestDeveloperSetting(database, 'is_instant_unit_travel_enabled', 1);

    expect(
      getCreationRules(
        database,
        createGatherersHutGatheringTripEventMock({
          villageId,
          troops: [
            {
              unitId: 'PHALANX',
              amount: 1,
              tileId: villageTileId,
              sourceTileId: villageTileId,
            },
          ],
        }),
      ).duration(Date.now()),
    ).toBe(0);
  });
});
