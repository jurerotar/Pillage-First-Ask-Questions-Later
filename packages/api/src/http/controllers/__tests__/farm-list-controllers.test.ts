import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import { prepareTestDatabase } from '@pillage-first/api/testing';
import {
  addTileToFarmList,
  cloneFarmList,
  createFarmList,
  deleteFarmList,
  getFarmList,
  getFarmLists,
  removeTileFromFarmList,
  updateFarmList,
  updateFarmListTile,
} from '../farm-list-controllers';
import { createControllerArgs } from './utils/controller-args';

const getTargetTileIds = (farmList: ReturnType<typeof getFarmList>) => {
  return farmList.targets.map(({ tileId }) => tileId);
};

describe('farm-list-controllers', () => {
  const villageId = 1;
  const troops = { PHALANX: 5, SWORDSMAN: 3 };

  test('should manage farm lists', async () => {
    using database = await prepareTestDatabase();

    const [firstTileId, secondTileId, ...additionalTileIds] =
      database.selectValues({
        sql: 'SELECT id FROM tiles ORDER BY id LIMIT 101;',
        schema: z.number(),
      });

    // 1. Create a farm list
    createFarmList(
      database,
      createControllerArgs<'/villages/:villageId/farm-lists', 'post'>({
        path: { villageId },
        body: { name: 'My Farm List' },
      }),
    );

    // 2. Get farm lists
    const farmLists = getFarmLists(
      database,
      createControllerArgs<'/villages/:villageId/farm-lists'>({
        path: { villageId },
      }),
    );

    expect(farmLists).toHaveLength(1);
    expect(farmLists[0].name).toBe('My Farm List');

    const farmListId = farmLists[0].id;

    // 3. Add tiles to farm list
    addTileToFarmList(
      database,
      createControllerArgs<'/farm-lists/:farmListId/tiles', 'post'>({
        path: { farmListId },
        body: { tileId: firstTileId, troops },
      }),
    );

    addTileToFarmList(
      database,
      createControllerArgs<'/farm-lists/:farmListId/tiles', 'post'>({
        path: { farmListId },
        body: { tileId: secondTileId, troops },
      }),
    );

    // 4. Get farm list details
    let farmList = getFarmList(
      database,
      createControllerArgs<'/farm-lists/:farmListId'>({
        path: { farmListId },
      }),
    );

    expect(farmList.name).toBe('My Farm List');
    expect(getTargetTileIds(farmList)).toStrictEqual([
      firstTileId,
      secondTileId,
    ]);

    // 5. Targets can only be added once
    expect(() => {
      addTileToFarmList(
        database,
        createControllerArgs<'/farm-lists/:farmListId/tiles', 'post'>({
          path: { farmListId },
          body: { tileId: firstTileId, troops },
        }),
      );
    }).toThrow('Target is already in this farm list');

    farmList = getFarmList(
      database,
      createControllerArgs<'/farm-lists/:farmListId'>({
        path: { farmListId },
      }),
    );

    expect(farmList.targets).toHaveLength(2);

    // 6. Remove a tile
    removeTileFromFarmList(
      database,
      createControllerArgs<'/farm-lists/:farmListId/tiles/:tileId', 'delete'>({
        path: { farmListId, tileId: firstTileId },
      }),
    );

    farmList = getFarmList(
      database,
      createControllerArgs<'/farm-lists/:farmListId'>({
        path: { farmListId },
      }),
    );

    expect(getTargetTileIds(farmList)).toStrictEqual([secondTileId]);

    // 7. Max 100 tiles limit
    for (let i = 0; i < 99; i += 1) {
      // Adding 99 more tiles makes it 100.
      addTileToFarmList(
        database,
        createControllerArgs<'/farm-lists/:farmListId/tiles', 'post'>({
          path: { farmListId },
          body: { tileId: additionalTileIds[i], troops },
        }),
      );
    }

    expect(() => {
      addTileToFarmList(
        database,
        createControllerArgs<'/farm-lists/:farmListId/tiles', 'post'>({
          path: { farmListId },
          body: { tileId: 9999, troops },
        }),
      );
    }).toThrow('Farm list cannot have more than 100 tiles');

    // 8. Update farm list name
    updateFarmList(
      database,
      createControllerArgs<'/farm-lists/:farmListId', 'patch'>({
        path: { farmListId },
        body: { name: 'New Farm List Name' },
      }),
    );

    farmList = getFarmList(
      database,
      createControllerArgs<'/farm-lists/:farmListId'>({
        path: { farmListId },
      }),
    );

    expect(farmList.name).toBe('New Farm List Name');

    // 9. Delete farm list
    deleteFarmList(
      database,
      createControllerArgs<'/farm-lists/:farmListId', 'delete'>({
        path: { farmListId },
      }),
    );

    const farmListsAfterDelete = getFarmLists(
      database,
      createControllerArgs<'/villages/:villageId/farm-lists'>({
        path: { villageId },
      }),
    );

    expect(farmListsAfterDelete).toHaveLength(0);
  });

  test('should clone farm list to another village without changing source', async () => {
    using database = await prepareTestDatabase();

    const [firstTileId, secondTileId] = database.selectValues({
      sql: 'SELECT id FROM tiles ORDER BY id LIMIT 2;',
      schema: z.number(),
    });

    createFarmList(
      database,
      createControllerArgs<'/villages/:villageId/farm-lists', 'post'>({
        path: { villageId: 1 },
        body: { name: 'Source List' },
      }),
    );

    const sourceFarmListId = getFarmLists(
      database,
      createControllerArgs<'/villages/:villageId/farm-lists'>({
        path: { villageId: 1 },
      }),
    )[0].id;

    addTileToFarmList(
      database,
      createControllerArgs<'/farm-lists/:farmListId/tiles', 'post'>({
        path: { farmListId: sourceFarmListId },
        body: { tileId: firstTileId, troops },
      }),
    );

    addTileToFarmList(
      database,
      createControllerArgs<'/farm-lists/:farmListId/tiles', 'post'>({
        path: { farmListId: sourceFarmListId },
        body: { tileId: secondTileId, troops },
      }),
    );

    cloneFarmList(
      database,
      createControllerArgs<'/farm-lists/:farmListId/clone', 'post'>({
        path: { farmListId: sourceFarmListId },
        body: { villageId: 2 },
      }),
    );

    const sourceFarmList = getFarmList(
      database,
      createControllerArgs<'/farm-lists/:farmListId'>({
        path: { farmListId: sourceFarmListId },
      }),
    );

    const village2FarmLists = getFarmLists(
      database,
      createControllerArgs<'/villages/:villageId/farm-lists'>({
        path: { villageId: 2 },
      }),
    );

    expect(village2FarmLists).toHaveLength(1);

    const clonedFarmListId = village2FarmLists[0].id;
    const clonedFarmList = getFarmList(
      database,
      createControllerArgs<'/farm-lists/:farmListId'>({
        path: { farmListId: clonedFarmListId },
      }),
    );

    expect(clonedFarmListId).not.toBe(sourceFarmListId);
    expect(clonedFarmList.name).toBe('Source List');
    expect(clonedFarmList.targets).toStrictEqual(sourceFarmList.targets);
    expect(sourceFarmList.name).toBe('Source List');
    expect(getTargetTileIds(sourceFarmList)).toStrictEqual([
      firstTileId,
      secondTileId,
    ]);
  });

  test('should return type, coordinates and village name for each target', async () => {
    using database = await prepareTestDatabase();

    const selectTile = (sql: string) => {
      return database.selectObject({
        sql,
        schema: z.strictObject({
          id: z.number(),
          x: z.number(),
          y: z.number(),
          name: z.string().nullable(),
        }),
      })!;
    };

    const villageTile = selectTile(`
      SELECT t.id, t.x, t.y, v.name
      FROM villages v
        JOIN tiles t ON t.id = v.tile_id
      WHERE v.id = 2;
    `);
    const occupiedOasisTile = selectTile(`
      SELECT t.id, t.x, t.y, NULL AS name
      FROM oasis o
        JOIN tiles t ON t.id = o.tile_id
      WHERE o.village_id IS NOT NULL
      LIMIT 1;
    `);
    const emptyTile = selectTile(`
      SELECT t.id, t.x, t.y, NULL AS name
      FROM tiles t
      WHERE t.type_id = 1
        AND NOT EXISTS (SELECT 1 FROM villages v WHERE v.tile_id = t.id)
      LIMIT 1;
    `);

    createFarmList(
      database,
      createControllerArgs<'/villages/:villageId/farm-lists', 'post'>({
        path: { villageId },
        body: { name: 'My Farm List' },
      }),
    );

    const [{ id: farmListId }] = getFarmLists(
      database,
      createControllerArgs<'/villages/:villageId/farm-lists'>({
        path: { villageId },
      }),
    );

    const getTargets = () => {
      return getFarmList(
        database,
        createControllerArgs<'/farm-lists/:farmListId'>({
          path: { farmListId },
        }),
      ).targets;
    };

    expect(getTargets()).toStrictEqual([]);

    for (const { id } of [villageTile, occupiedOasisTile, emptyTile]) {
      addTileToFarmList(
        database,
        createControllerArgs<'/farm-lists/:farmListId/tiles', 'post'>({
          path: { farmListId },
          body: { tileId: id, troops },
        }),
      );
    }

    const targets = getTargets();

    expect(targets).toHaveLength(3);
    expect(targets).toContainEqual({
      tileId: villageTile.id,
      type: 'free',
      coordinates: { x: villageTile.x, y: villageTile.y },
      villageName: villageTile.name,
      resource: null,
      bonusType: null,
      troops,
    });
    expect(targets).toContainEqual({
      tileId: occupiedOasisTile.id,
      type: 'oasis',
      coordinates: { x: occupiedOasisTile.x, y: occupiedOasisTile.y },
      villageName: null,
      resource: expect.any(String),
      bonusType: expect.any(Number),
      troops,
    });
    expect(targets).toContainEqual({
      tileId: emptyTile.id,
      type: 'free',
      coordinates: { x: emptyTile.x, y: emptyTile.y },
      villageName: null,
      resource: null,
      bonusType: null,
      troops,
    });
  });

  test.each([
    { bonuses: [['wood', 25]], resource: 'wood', bonusType: 1 },
    {
      bonuses: [
        ['wheat', 25],
        ['clay', 25],
      ],
      resource: 'clay',
      bonusType: 2,
    },
    { bonuses: [['wheat', 50]], resource: 'wheat', bonusType: 3 },
    { bonuses: [], resource: null, bonusType: null },
  ])(
    'should return resource $resource and bonus type $bonusType for an oasis target',
    async ({ bonuses, resource, bonusType }) => {
      using database = await prepareTestDatabase();

      const tileId = database.selectValue({
        sql: 'SELECT tile_id FROM oasis ORDER BY id LIMIT 1;',
        schema: z.number(),
      })!;

      database.exec({
        sql: 'DELETE FROM oasis WHERE tile_id = $tile_id;',
        bind: { $tile_id: tileId },
      });

      for (const [bonusResource, bonus] of bonuses) {
        database.exec({
          sql: `
          INSERT INTO oasis (tile_id, resource_id, bonus)
          SELECT $tile_id, id, $bonus
          FROM resource_ids
          WHERE resource = $resource;
        `,
          bind: { $tile_id: tileId, $bonus: bonus, $resource: bonusResource },
        });
      }

      createFarmList(
        database,
        createControllerArgs<'/villages/:villageId/farm-lists', 'post'>({
          path: { villageId },
          body: { name: 'My Farm List' },
        }),
      );

      const [{ id: farmListId }] = getFarmLists(
        database,
        createControllerArgs<'/villages/:villageId/farm-lists'>({
          path: { villageId },
        }),
      );

      addTileToFarmList(
        database,
        createControllerArgs<'/farm-lists/:farmListId/tiles', 'post'>({
          path: { farmListId },
          body: { tileId, troops },
        }),
      );

      const { targets } = getFarmList(
        database,
        createControllerArgs<'/farm-lists/:farmListId'>({
          path: { farmListId },
        }),
      );

      expect(targets).toHaveLength(1);
      expect(targets[0]).toMatchObject({
        tileId,
        resource,
        bonusType,
        troops,
      });
    },
  );

  test('should replace troops of a target without affecting other targets', async () => {
    using database = await prepareTestDatabase();

    const [firstTileId, secondTileId, thirdTileId] = database.selectValues({
      sql: 'SELECT id FROM tiles ORDER BY id LIMIT 3;',
      schema: z.number(),
    });

    createFarmList(
      database,
      createControllerArgs<'/villages/:villageId/farm-lists', 'post'>({
        path: { villageId },
        body: { name: 'My Farm List' },
      }),
    );

    const [{ id: farmListId }] = getFarmLists(
      database,
      createControllerArgs<'/villages/:villageId/farm-lists'>({
        path: { villageId },
      }),
    );

    for (const tileId of [firstTileId, secondTileId]) {
      addTileToFarmList(
        database,
        createControllerArgs<'/farm-lists/:farmListId/tiles', 'post'>({
          path: { farmListId },
          body: { tileId, troops },
        }),
      );
    }

    updateFarmListTile(
      database,
      createControllerArgs<'/farm-lists/:farmListId/tiles/:tileId', 'patch'>({
        path: { farmListId, tileId: firstTileId },
        body: { troops: { THEUTATES_THUNDER: 10 } },
      }),
    );

    const farmList = getFarmList(
      database,
      createControllerArgs<'/farm-lists/:farmListId'>({
        path: { farmListId },
      }),
    );

    // Targets are counted once, no matter how many unit types they have.
    expect(farmList.targetCount).toBe(2);
    expect(farmList.targets).toMatchObject([
      { tileId: firstTileId, troops: { THEUTATES_THUNDER: 10 } },
      { tileId: secondTileId, troops },
    ]);

    expect(() => {
      updateFarmListTile(
        database,
        createControllerArgs<'/farm-lists/:farmListId/tiles/:tileId', 'patch'>({
          path: { farmListId, tileId: thirdTileId },
          body: { troops },
        }),
      );
    }).toThrow('Target is not in this farm list');
  });
});
