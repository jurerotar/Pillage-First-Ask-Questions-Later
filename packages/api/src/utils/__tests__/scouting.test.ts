import { expect, test } from 'vitest';
import {
  createTestVillage,
  prepareTestDatabase,
  prepareTestOasisWithAnimals,
  setTestBuildingLevel,
} from '@pillage-first/api/testing';
import { getScoutingTarget } from '../scouting';

test('both scouting missions use the wall, but only defense scouting reports buildings', async () => {
  using database = await prepareTestDatabase();
  const { id, tileId: targetTileId } = createTestVillage(
    database,
    'Scout target',
  );

  setTestBuildingLevel(database, id, 'RESIDENCE', 7, 19);
  setTestBuildingLevel(database, id, 'WAREHOUSE', 8, 20);
  setTestBuildingLevel(database, id, 'STONEMASON', 0, 21);
  setTestBuildingLevel(database, id, 'ROMAN_WALL', 12, 40);

  expect(
    getScoutingTarget(database, { targetTileId, scoutingTarget: 'resources' }),
  ).toEqual({
    villageId: id,
    wallLevel: 12,
    defensiveStructures: [],
  });

  expect(
    getScoutingTarget(database, {
      targetTileId,
      scoutingTarget: 'defensiveStructures',
    }),
  ).toEqual({
    villageId: id,
    wallLevel: 12,
    defensiveStructures: [
      { buildingId: 'RESIDENCE', level: 7 },
      { buildingId: 'ROMAN_WALL', level: 12 },
    ],
  });
});

test('an occupied oasis identifies its owner without inheriting village defenses', async () => {
  using database = await prepareTestDatabase();
  const { id } = createTestVillage(database, 'Oasis owner');
  const targetTileId = prepareTestOasisWithAnimals(database, 'RAT', 1);

  setTestBuildingLevel(database, id, 'ROMAN_WALL', 20, 40);

  database.exec({
    sql: 'UPDATE oasis SET village_id = $id WHERE tile_id = $tile',
    bind: { $id: id, $tile: targetTileId },
  });

  const expected = { villageId: id, wallLevel: 0, defensiveStructures: [] };

  expect(
    getScoutingTarget(database, { targetTileId, scoutingTarget: 'resources' }),
  ).toEqual(expected);
  expect(
    getScoutingTarget(database, {
      targetTileId,
      scoutingTarget: 'defensiveStructures',
    }),
  ).toEqual(expected);
});
