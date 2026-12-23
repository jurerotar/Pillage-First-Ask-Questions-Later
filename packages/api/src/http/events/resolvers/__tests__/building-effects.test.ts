import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  prepareTestDatabase,
  setTestVillageResources,
} from '@pillage-first/api/testing';
import {
  createBuildingConstructionEventMock,
  createBuildingDestructionEventMock,
  createBuildingLevelChangeEventMock,
} from '@pillage-first/mocks/event';
import type { Building } from '@pillage-first/types/models/building';
import {
  createBuildingPlaceholder,
  removeBuildingPlaceholder,
} from '../../../../utils/buildings';
import { createEvents } from '../../../../utils/create-event';
import { buildingConstructionResolver } from '../building-construction-resolver';
import { buildingDestructionResolver } from '../building-destruction-resolver';
import { buildingLevelChangeResolver } from '../building-level-change-resolver';

describe('building effects', () => {
  const buildingsToTest: { id: Building['id']; effectId: string }[] = [
    { id: 'BARRACKS', effectId: 'barracksTrainingDuration' },
    { id: 'GREAT_BARRACKS', effectId: 'greatBarracksTrainingDuration' },
    { id: 'STABLE', effectId: 'stableTrainingDuration' },
    { id: 'GREAT_STABLE', effectId: 'greatStableTrainingDuration' },
    { id: 'WORKSHOP', effectId: 'workshopTrainingDuration' },
  ];

  for (const { id, effectId } of buildingsToTest) {
    test(`should update ${effectId} effect when ${id} is upgraded`, async () => {
      using database = await prepareTestDatabase();

      const villageId = 1;
      const buildingFieldId = 20;

      // Construct building at level 0
      buildingConstructionResolver.resolve(
        database,
        createBuildingConstructionEventMock({
          id: Math.floor(Math.random() * 1_000_000),
          startsAt: 1000,
          duration: 500,
          villageId,
          buildingFieldId,
          buildingId: id,
          level: 0,
          previousLevel: 0,
        }),
        createEvents,
      );

      // Verify level 0 effect value (should be 1)
      const effectValue0 = database.selectValue({
        sql: 'SELECT value FROM effects WHERE tile_id = (SELECT tile_id FROM villages WHERE id = $village_id) AND source_specifier = $field_id AND effect_id = (SELECT id FROM effect_ids WHERE effect = $effectId);',
        bind: {
          $village_id: villageId,
          $field_id: buildingFieldId,
          $effectId: effectId,
        },
        schema: z.number(),
      });

      expect(effectValue0).toBe(1);

      // Level up to level 2 (valuesPerLevel[2] = 0.9091)
      buildingLevelChangeResolver.resolve(
        database,
        createBuildingLevelChangeEventMock({
          id: Math.floor(Math.random() * 1_000_000),
          startsAt: 2000,
          duration: 500,
          villageId,
          buildingFieldId,
          buildingId: id,
          level: 2,
          previousLevel: 1,
        }),
        createEvents,
      );

      // Verify level 2 effect value
      const effectValue2 = database.selectValue({
        sql: 'SELECT value FROM effects WHERE tile_id = (SELECT tile_id FROM villages WHERE id = $village_id) AND source_specifier = $field_id AND effect_id = (SELECT id FROM effect_ids WHERE effect = $effectId);',
        bind: {
          $village_id: villageId,
          $field_id: buildingFieldId,
          $effectId: effectId,
        },
        schema: z.number(),
      });

      expect(effectValue2).toBeCloseTo(0.9091, 4);
    });
  }
});

describe.each([
  'WAREHOUSE',
  'GRANARY',
  'GREAT_WAREHOUSE',
  'GREAT_GRANARY',
] as const)('%s storage loss', (buildingId) => {
  test.each(['demolition', 'downgrade'] as const)(
    'persists the reduced resource limit after %s',
    async (change) => {
      using database = await prepareTestDatabase();

      const timestamp = 10_000;
      const { id: villageId, tileId } = createTestVillage(
        database,
        'Storage test',
        {
          resourceSite: { updatedAt: timestamp },
        },
      );
      const buildingFieldId = 20;

      createBuildingPlaceholder(
        database,
        villageId,
        buildingFieldId,
        buildingId,
      );

      const event = createBuildingLevelChangeEventMock({
        villageId,
        buildingFieldId,
        buildingId,
        previousLevel: 0,
        level: 10,
        resolvesAt: timestamp,
      });

      buildingLevelChangeResolver.resolve(database, event, createEvents);

      const isGranary = buildingId.endsWith('GRANARY');

      setTestVillageResources(
        database,
        tileId,
        {
          wood: isGranary ? 100 : 5000,
          clay: isGranary ? 100 : 5000,
          iron: isGranary ? 100 : 5000,
          wheat: isGranary ? 5000 : 100,
        },
        timestamp,
      );

      if (change === 'demolition') {
        buildingDestructionResolver.resolve(
          database,
          createBuildingDestructionEventMock({
            villageId,
            buildingFieldId,
            buildingId,
            previousLevel: 10,
            resolvesAt: timestamp,
          }),
          createEvents,
        );
      } else {
        buildingLevelChangeResolver.resolve(
          database,
          {
            ...event,
            previousLevel: 10,
            level: 1,
          },
          createEvents,
        );
      }

      const resources = database.selectObject({
        sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
        bind: { $tile_id: tileId },
        schema: z.strictObject({
          wood: z.number(),
          clay: z.number(),
          iron: z.number(),
          wheat: z.number(),
        }),
      })!;

      const reducedCapacity =
        change === 'demolition'
          ? 800
          : buildingId.startsWith('GREAT_')
            ? 3600
            : 1200;

      expect(resources).toEqual({
        wood: isGranary ? 100 : reducedCapacity,
        clay: isGranary ? 100 : reducedCapacity,
        iron: isGranary ? 100 : reducedCapacity,
        wheat: isGranary ? reducedCapacity : 100,
      });
    },
  );
});

test('removing a scheduled new-building placeholder removes its field and effects', async () => {
  using database = await prepareTestDatabase();

  const villageId = 1;
  const buildingFieldId = 25;
  const buildingId: Building['id'] = 'CRANNY';
  const getPopulationEffect = () =>
    database.selectValue({
      sql: `
        SELECT value
        FROM effects
        WHERE tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND source_specifier = 0
          AND effect_id = (
            SELECT id FROM effect_ids WHERE effect = 'wheatProduction'
          );
      `,
      bind: { $village_id: villageId },
      schema: z.number(),
    });

  const populationBefore = getPopulationEffect();

  createBuildingPlaceholder(database, villageId, buildingFieldId, buildingId);
  removeBuildingPlaceholder(database, villageId, buildingFieldId, buildingId);

  const fieldCount = database.selectValue({
    sql: `
      SELECT COUNT(*)
      FROM building_fields
      WHERE village_id = $village_id AND field_id = $building_field_id;
    `,
    bind: {
      $village_id: villageId,
      $building_field_id: buildingFieldId,
    },
    schema: z.number(),
  });

  const effectCount = database.selectValue({
    sql: `
      SELECT COUNT(*)
      FROM effects
      WHERE tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
        AND source_specifier = $building_field_id
        AND source_id = (
          SELECT id FROM effect_source_ids WHERE source = 'building'
        );
    `,
    bind: {
      $village_id: villageId,
      $building_field_id: buildingFieldId,
    },
    schema: z.number(),
  });

  expect(fieldCount).toBe(0);

  expect(effectCount).toBe(0);

  expect(getPopulationEffect()).toBe(populationBefore);
});
