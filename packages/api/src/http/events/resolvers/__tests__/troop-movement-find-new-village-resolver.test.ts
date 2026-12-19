import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
  setTestVillageResources,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { createTroopMovementFindNewVillageEventMock } from '@pillage-first/mocks/event';
import { effectSchema } from '@pillage-first/types/models/effect';
import { questIdSchema } from '@pillage-first/types/models/quest';
import {
  reportOutcomeSchema,
  reportTypeSchema,
} from '@pillage-first/types/models/report';
import { resourcesSchema } from '@pillage-first/types/models/resource';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { villageSchema } from '@pillage-first/types/models/village';
import {
  insertEffectQuery,
  selectWheatProductionEffectIdQuery,
} from '../../../../queries/effect-queries';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import {
  addPlayerCulturePoints,
  getPlayerCulturePointsRequirementContext,
} from '../../../../utils/culture-points';
import { insertEvents } from '../../../../utils/insert-events';
import { calculateResourceSiteResourcesAt } from '../../../../utils/resource-site';
import { getVillageTileId } from '../../../../utils/village';
import { findNewVillageMovementResolver } from '../troop-movement-find-new-village-resolver';
import {
  getTroopWheatProductionEffectValue,
  setTroopWheatProductionEffectValue,
} from './troop-movement-helpers';

describe('creation validation', () => {
  test.each([
    ['GAUL_SETTLER', 3, 'PHALANX'],
    ['GAUL_SETTLER', 3, 'GAUL_SETTLER'],
    ['GAUL_SETTLER', 2, null],
    ['GAUL_SETTLER', 4, null],
    ['ROMAN_SETTLER', 3, null],
    ['PHALANX', 3, null],
  ] as const)(
    'rejects a founding party of %s x %i plus %s',
    async (unitId, amount, extra) => {
      using database = await prepareTestDatabase();

      const { id: villageId, tileId: originTileId } = getTestVillage(database);

      const targetTileId = database.selectValue({
        sql: "SELECT id FROM tiles WHERE type_id = (SELECT id FROM tile_type_ids WHERE type = 'free') AND id NOT IN (SELECT tile_id FROM villages) LIMIT 1;",
        schema: z.number(),
      })!;

      const tile = { tileId: originTileId, sourceTileId: originTileId };
      const event = createTroopMovementFindNewVillageEventMock({
        villageId,
        originTileId,
        targetTileId,
        troops: [
          { ...tile, unitId, amount },
          ...(extra ? [{ ...tile, unitId: extra, amount: 1 }] : []),
        ],
      });

      expect(getCreationRules(database, event).validate(Date.now())).toContain(
        'Exactly 3 settlers must be selected',
      );
    },
  );

  test('troopMovementFindNewVillage - rejects the movement if target is occupied', async () => {
    using database = await prepareTestDatabase();

    const { tileId: targetTileId } = getTestVillage(database);

    expect(
      getCreationRules(
        database,
        createTroopMovementFindNewVillageEventMock({
          targetTileId,
          troops: [
            {
              unitId: 'ROMAN_SETTLER',
              amount: 3,
              tileId: 1,
              sourceTileId: 1,
            },
          ],
        }),
      ).validate(Date.now()),
    ).toContain('Target tile must be unoccupied');
  });
});

test('pending founding missions reserve culture-point capacity until removed', async () => {
  using database = await prepareTestDatabase();

  const { id: villageId, tileId: originTileId } = getTestVillage(database);

  const [firstTarget, secondTarget] = database.selectValues({
    sql: `
      SELECT t.id FROM tiles t
      WHERE NOT EXISTS (SELECT 1 FROM villages v WHERE v.tile_id = t.id)
        AND NOT EXISTS (SELECT 1 FROM oasis o WHERE o.tile_id = t.id)
      LIMIT 2;
    `,
    schema: z.number(),
  });

  const mission = createTroopMovementFindNewVillageEventMock({
    villageId,
    originTileId,
    targetTileId: firstTarget,
    duration: 60_000,
    troops: [
      {
        unitId: 'GAUL_SETTLER',
        amount: 3,
        tileId: originTileId,
        sourceTileId: originTileId,
      },
    ],
  });

  const initialContext = getPlayerCulturePointsRequirementContext(database);

  database.exec({
    sql: `
      UPDATE culture_points
      SET culture_points = $points, culture_points_updated_at = $now
      WHERE player_id = $player_id;
    `,
    bind: {
      $points: initialContext.nextVillageCulturePointsRequirement,
      $now: Date.now(),
      $player_id: PLAYER_ID,
    },
  });

  expect(
    getCreationRules(database, mission).validate(Date.now()),
  ).toStrictEqual([]);

  insertEvents(database, [mission]);

  const reservedContext = getPlayerCulturePointsRequirementContext(database);

  expect(reservedContext.villageCount).toBe(initialContext.villageCount);

  expect(reservedContext.nextVillageCulturePointsRequirement).toBeGreaterThan(
    initialContext.nextVillageCulturePointsRequirement,
  );

  const secondMission = { ...mission, targetTileId: secondTarget };

  expect(
    getCreationRules(database, secondMission).validate(Date.now()),
  ).toContain(
    `Not enough culture points. ${reservedContext.nextVillageCulturePointsRequirement} culture points are required to found the next village.`,
  );

  addPlayerCulturePoints(
    database,
    reservedContext.nextVillageCulturePointsRequirement -
      initialContext.nextVillageCulturePointsRequirement,
    Date.now(),
  );

  expect(
    getCreationRules(database, secondMission).validate(Date.now()),
  ).toStrictEqual([]);

  database.exec({
    sql: `
      DELETE FROM events
      WHERE
        type = 'troopMovementFindNewVillage'
        AND village_id = $village_id;
    `,
    bind: { $village_id: villageId },
  });

  expect(getPlayerCulturePointsRequirementContext(database)).toStrictEqual(
    initialContext,
  );
});

describe('find new village movement', () => {
  test('charges settler upkeep until founding and preserves other troop upkeep', async () => {
    using database = await prepareTestDatabase();

    const sourceTileId = getVillageTileId(database, 1);

    const targetTileId = database.selectValue({
      sql: `
        SELECT t.id FROM tiles t
        WHERE t.type_id = (SELECT id FROM tile_type_ids WHERE type = 'free')
          AND NOT EXISTS (SELECT 1 FROM villages WHERE tile_id = t.id)
        LIMIT 1;
      `,
      schema: z.number(),
    })!;

    const startsAt = 1_000_000;
    const hour = 3_600_000;
    const resolvesAt = startsAt + hour;
    const wheatEffectId = database.selectValue({
      sql: selectWheatProductionEffectIdQuery,
      schema: z.number(),
    })!;

    database.exec({
      sql: `
        DELETE FROM effects WHERE effect_id IN (
          SELECT id FROM effect_ids
          WHERE effect IN ('wheatProduction', 'unitWheatConsumption')
        );
      `,
    });

    for (const [source, value] of [
      ['building', 100],
      ['troops', 10],
    ] as const) {
      database.exec({
        sql: insertEffectQuery,
        bind: {
          $effect_id: wheatEffectId,
          $value: value,
          $type: 'base',
          $scope: 'village',
          $source: source,
          $tile_id: sourceTileId,
          $source_specifier: 0,
        },
      });
    }

    setTestVillageResources(
      database,
      sourceTileId,
      { wood: 0, clay: 0, iron: 0, wheat: 100 },
      startsAt,
    );

    findNewVillageMovementResolver.resolve(
      database,
      createTroopMovementFindNewVillageEventMock({
        villageId: 1,
        originTileId: sourceTileId,
        targetTileId,
        startsAt,
        duration: hour,
        resolvesAt,
        troops: [
          {
            unitId: 'GAUL_SETTLER',
            amount: 3,
            tileId: sourceTileId,
            sourceTileId,
          },
        ],
      }),
      createEvents,
    );

    // The elapsed hour consumes 10 wheat; subsequent hours consume only the remaining 7.
    expect(
      calculateResourceSiteResourcesAt(database, sourceTileId, resolvesAt)
        .currentWheat,
    ).toBe(190);

    expect(
      calculateResourceSiteResourcesAt(
        database,
        sourceTileId,
        resolvesAt + hour,
      ).currentWheat,
    ).toBe(283);

    expect(getTroopWheatProductionEffectValue(database, 1)).toBe(7);

    const newVillageId = database.selectValue({
      sql: 'SELECT id FROM villages WHERE tile_id = $tile_id;',
      bind: { $tile_id: targetTileId },
      schema: villageSchema.shape.id,
    })!;

    expect(getTroopWheatProductionEffectValue(database, newVillageId)).toBe(0);
  });

  test('should create a new village with building fields, resource site, and quests', async () => {
    using database = await prepareTestDatabase();

    // Pick a free tile that is not (0,0)
    const targetTile = database.selectObject({
      sql: "SELECT id, x, y, resource_field_composition_id FROM tiles WHERE type_id = (SELECT id FROM tile_type_ids WHERE type = 'free') AND NOT (x = 0 AND y = 0) LIMIT 1;",
      schema: z.strictObject({
        id: z.number(),
        x: z.number(),
        y: z.number(),
        resource_field_composition_id: z.number(),
      }),
    })!;

    const resolvesAt = 2000;

    // Set initial troop consumption for source village to 3 (3 settlers)
    setTroopWheatProductionEffectValue(database, 1, 3);

    const sourceTileId = getVillageTileId(database, 1);

    const mockEvent = createTroopMovementFindNewVillageEventMock({
      id: 1,
      startsAt: 1000,
      duration: 1000,
      villageId: 1, // existing village
      originTileId: sourceTileId,
      targetTileId: targetTile.id,
      troops: [],
    });

    findNewVillageMovementResolver.resolve(database, mockEvent, createEvents);

    // Verify village creation
    const newVillage = database.selectObject({
      sql: 'SELECT id, name, slug, tile_id FROM villages WHERE tile_id = $tile_id;',
      bind: { $tile_id: targetTile.id },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        name: villageSchema.shape.name,
        slug: villageSchema.shape.slug,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    expect(newVillage.name).toBe('New village');

    expect(newVillage.slug).toBe('v-2'); // 2nd village for player

    const villageFoundedReport = database.selectObject({
      sql: `
        SELECT r.village_id, r.timestamp, rti.report_type, roi.report_outcome,
          vfr.origin_tile_id, vfr.target_tile_id
        FROM reports r
        JOIN report_type_ids rti ON rti.id = r.type_id
        JOIN report_outcome_ids roi ON roi.id = r.report_outcome_id
        JOIN village_founding_reports vfr ON vfr.report_id = r.id
        WHERE rti.report_type = 'villageFounded'
        ORDER BY r.id DESC
        LIMIT 1;
      `,
      schema: z.strictObject({
        village_id: z.number(),
        timestamp: z.number(),
        report_type: reportTypeSchema,
        report_outcome: reportOutcomeSchema,
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
      }),
    })!;

    expect(villageFoundedReport).toStrictEqual({
      village_id: mockEvent.villageId,
      timestamp: mockEvent.resolvesAt,
      report_type: 'villageFounded',
      report_outcome: 'villageFounded',
      origin_tile_id: mockEvent.originTileId,
      target_tile_id: targetTile.id,
    });

    const gatheringExpeditionState = database.selectValue({
      sql: 'SELECT completed FROM gatherers_hut_expeditions WHERE village_id = $village_id;',
      bind: { $village_id: newVillage.id },
      schema: z.number(),
    })!;

    expect(gatheringExpeditionState).toBe(0);

    // Verify building fields
    const buildingFields = database.selectObjects({
      sql: 'SELECT field_id, building_id, level FROM building_fields WHERE village_id = $village_id;',
      bind: { $village_id: newVillage.id },
      schema: z.strictObject({
        field_id: z.number(),
        building_id: z.number(),
        level: z.number(),
      }),
    });

    // buildingFieldsFactory 'player' size creates 18 resource fields + Rally Point (39) + Main Building (38) + Wall (40) = 21 fields
    expect(buildingFields).toHaveLength(21);

    // Check Main Building level 1
    const mainBuilding = buildingFields.find((f) => f.field_id === 38);

    expect(mainBuilding?.level).toBe(1);

    // Verify resource site
    const resourceSite = database.selectObject({
      sql: 'SELECT wood, clay, iron, wheat, updated_at FROM resource_sites WHERE tile_id = $tile_id;',
      bind: { $tile_id: targetTile.id },
      schema: z.strictObject({
        ...resourcesSchema.shape,
        updated_at: z.number(),
      }),
    })!;

    expect(resourceSite.wood).toBe(750);

    expect(resourceSite.updated_at).toBe(resolvesAt);

    // Verify quests
    const quests = database.selectObjects({
      sql: 'SELECT quest_id, completed_at FROM quests WHERE village_id = $village_id;',
      bind: { $village_id: newVillage.id },
      schema: z.strictObject({
        quest_id: questIdSchema,
        completed_at: z.number().nullable(),
      }),
    });

    // Check if some key quests are present
    const questIds = quests.map((q) => q.quest_id);

    expect(questIds).toContain('oneOf-MAIN_BUILDING-1');

    expect(questIds).toContain('oneOf-WHEAT_FIELD-1');

    // Main Building level 1 quest should be completed
    const mainBuildingQuest = quests.find(
      (q) => q.quest_id === 'oneOf-MAIN_BUILDING-1',
    );

    expect(mainBuildingQuest?.completed_at).toBe(resolvesAt);

    // Check building wheat consumption (population)
    const buildingWheatEffects = database.selectObjects({
      sql: `
        SELECT
          ei.effect AS id,
          e.value,
          et.type,
          es.scope,
          eso.source,
          e.tile_id AS tileId,
          e.source_specifier AS sourceSpecifier
        FROM effects e
          JOIN effect_ids ei ON e.effect_id = ei.id
          JOIN effect_type_ids et ON et.id = e.type_id
          JOIN effect_scope_ids es ON es.id = e.scope_id
          JOIN effect_source_ids eso ON eso.id = e.source_id
        WHERE
          e.tile_id = (SELECT tile_id FROM villages WHERE id = $villageId)
          AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'building')
          AND ei.effect = 'wheatProduction';
      `,
      bind: { $villageId: newVillage.id },
      schema: effectSchema,
    });

    // Main Building level 1 (2) + Rally Point level 1 (1) = 3
    expect(buildingWheatEffects.length).toBeGreaterThan(0);

    // Find the one with source_specifier 0 (base effect)
    const baseBuildingEffect = buildingWheatEffects.find(
      (e) => e.sourceSpecifier === 0,
    );

    expect(baseBuildingEffect).toBeDefined();

    expect(baseBuildingEffect!.value).toBe(-3);

    // Verify troop consumption (should be 0 since no troops were at the tile)
    const troopWheatEffects = database.selectObjects({
      sql: `
        SELECT
          ei.effect AS id,
          e.value,
          et.type,
          es.scope,
          eso.source,
          e.tile_id AS tileId,
          e.source_specifier AS sourceSpecifier
        FROM effects e
          JOIN effect_ids ei ON e.effect_id = ei.id
          JOIN effect_type_ids et ON et.id = e.type_id
          JOIN effect_scope_ids es ON es.id = e.scope_id
          JOIN effect_source_ids eso ON eso.id = e.source_id
        WHERE
          e.tile_id = (SELECT tile_id FROM villages WHERE id = $villageId)
          AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
          AND ei.effect = 'wheatProduction';
      `,
      bind: { $villageId: newVillage.id },
      schema: effectSchema,
    });

    expect(troopWheatEffects).toHaveLength(1);

    expect(troopWheatEffects[0].sourceSpecifier).toBe(0);

    expect(troopWheatEffects[0].value).toBe(0);

    // Verify troop consumption in source village
    const sourceTroopWheatEffects = database.selectValues({
      sql: "SELECT e.value FROM effects e JOIN effect_ids ei ON e.effect_id = ei.id WHERE e.tile_id = (SELECT tile_id FROM villages WHERE id = 1) AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops') AND ei.effect = 'wheatProduction';",
      schema: z.number(),
    });

    // Assuming initial value was 3 (for 3 settlers)
    expect(sourceTroopWheatEffects[0]).toBe(0);
  });
});
