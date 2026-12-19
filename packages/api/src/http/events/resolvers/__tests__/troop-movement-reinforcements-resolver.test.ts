import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  getTestVillage,
  prepareTestDatabase,
} from '@pillage-first/api/testing';
import { createTroopMovementReinforcementsEventMock } from '@pillage-first/mocks/event';
import {
  reportOutcomeSchema,
  reportTypeSchema,
} from '@pillage-first/types/models/report';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import { createEvents } from '../../../../utils/create-event';
import { reinforcementMovementResolver } from '../troop-movement-reinforcements-resolver';
import {
  getTroopWheatProductionEffectValue,
  setTroopWheatProductionEffectValue,
} from './troop-movement-helpers';

describe('creation validation', () => {
  test('reinforcements must leave the current village', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId, tileId } = getTestVillage(database);
    const target = createTestVillage(database, 'Reinforcement target');

    const validate = (targetTileId: number) =>
      reinforcementMovementResolver
        .create(database, {
          type: 'troopMovementReinforcements',
          villageId,
          originTileId: tileId,
          targetTileId,
          troops: [
            { unitId: 'PHALANX', amount: 1, tileId, sourceTileId: tileId },
          ],
        })
        .validate(Date.now());

    expect(validate(tileId)).toStrictEqual([
      'Target tile cannot be the current village',
    ]);
    expect(validate(target.tileId)).toStrictEqual([]);
  });
});

describe('reinforcement movement', () => {
  test('should keep hero effects on origin village when hero is sent as reinforcement', async () => {
    using database = await prepareTestDatabase();

    const sourceVillageId = 1;
    const targetVillageId = 2;

    const sourceTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
      bind: { $village_id: sourceVillageId },
      schema: villageSchema.shape.tileId,
    })!;

    const targetVillageTileId = database.selectValue({
      sql: `
        SELECT v.tile_id AS tileId
        FROM villages v
        WHERE v.id = $village_id;
      `,
      bind: { $village_id: targetVillageId },
      schema: z.number(),
    })!;

    database.exec({
      sql: 'UPDATE heroes SET village_id = $village_id WHERE player_id = $player_id;',
      bind: { $village_id: sourceVillageId, $player_id: 1 },
    });

    database.exec({
      sql: "UPDATE effects SET tile_id = (SELECT tile_id FROM villages WHERE id = $village_id) WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero');",
      bind: { $village_id: sourceVillageId },
    });

    const sourceHeroEffectBeforeTileIds = database.selectValues({
      sql: "SELECT tile_id FROM effects WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero') AND tile_id = (SELECT tile_id FROM villages WHERE id = $village_id);",
      bind: { $village_id: sourceVillageId },
      schema: z.number(),
    });

    expect(sourceHeroEffectBeforeTileIds.length).toBeGreaterThan(0);

    const mockEvent = createTroopMovementReinforcementsEventMock({
      id: 1,
      startsAt: 1000,
      duration: 500,
      villageId: sourceVillageId,
      originTileId: sourceTileId,
      targetTileId: targetVillageTileId,
      troops: [
        {
          unitId: 'HERO',
          amount: 1,
          tileId: sourceTileId,
          sourceTileId,
        },
      ],
    });

    reinforcementMovementResolver.resolve(database, mockEvent, createEvents);

    const sourceHeroEffectAfterTileIds = database.selectValues({
      sql: "SELECT tile_id FROM effects WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero') AND tile_id = (SELECT tile_id FROM villages WHERE id = $village_id);",
      bind: { $village_id: sourceVillageId },
      schema: z.number(),
    });

    const targetHeroEffectAfterTileIds = database.selectValues({
      sql: "SELECT tile_id FROM effects WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero') AND tile_id = (SELECT tile_id FROM villages WHERE id = $village_id);",
      bind: { $village_id: targetVillageId },
      schema: z.number(),
    });

    expect(sourceHeroEffectAfterTileIds).toHaveLength(
      sourceHeroEffectBeforeTileIds.length,
    );

    expect(targetHeroEffectAfterTileIds).toHaveLength(0);

    const report = database.selectObject({
      sql: `
        SELECT rti.report_type, roi.report_outcome, mr.movement_type,
          mr.origin_tile_id, mr.target_tile_id, ui.unit AS unit_id, mru.amount
        FROM reports r
        JOIN report_type_ids rti ON rti.id = r.type_id
        JOIN report_outcome_ids roi ON roi.id = r.report_outcome_id
        JOIN movement_reports mr ON mr.report_id = r.id
        JOIN movement_report_units mru ON mru.movement_report_id = mr.id
        JOIN unit_ids ui ON ui.id = mru.unit_id
        WHERE rti.report_type = 'movement'
        ORDER BY r.id DESC LIMIT 1;
      `,
      schema: z.strictObject({
        report_type: reportTypeSchema,
        report_outcome: reportOutcomeSchema,
        movement_type: z.string(),
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
        unit_id: unitIdSchema,
        amount: z.int(),
      }),
    })!;

    expect(report).toStrictEqual({
      report_type: 'movement',
      report_outcome: 'troopMovement',
      movement_type: 'reinforcement',
      origin_tile_id: sourceTileId,
      target_tile_id: targetVillageTileId,
      unit_id: 'HERO',
      amount: 1,
    });
  });

  test('should not update hero village_id when hero is sent as reinforcement', async () => {
    using database = await prepareTestDatabase();

    const sourceVillageId = 1;
    const targetVillageId = 2;

    const sourceTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
      bind: { $village_id: sourceVillageId },
      schema: villageSchema.shape.tileId,
    })!;

    const targetVillageTileId = database.selectValue({
      sql: `
        SELECT v.tile_id AS tileId
        FROM villages v
        WHERE v.id = $village_id;
      `,
      bind: { $village_id: targetVillageId },
      schema: z.number(),
    })!;

    database.exec({
      sql: 'UPDATE heroes SET village_id = $village_id WHERE player_id = $player_id;',
      bind: { $village_id: sourceVillageId, $player_id: 1 },
    });

    const mockEvent = createTroopMovementReinforcementsEventMock({
      id: 1,
      startsAt: 1000,
      duration: 500,
      villageId: sourceVillageId,
      originTileId: sourceTileId,
      targetTileId: targetVillageTileId,
      troops: [
        {
          unitId: 'HERO',
          amount: 1,
          tileId: sourceTileId,
          sourceTileId,
        },
      ],
    });

    reinforcementMovementResolver.resolve(database, mockEvent, createEvents);

    const heroVillageId = database.selectValue({
      sql: 'SELECT village_id FROM heroes WHERE player_id = $player_id;',
      bind: { $player_id: 1 },
      schema: z.number(),
    });

    const reinforcedHeroAmount = database.selectValue({
      sql: `
        SELECT amount
        FROM troops
        WHERE
          tile_id = $tile_id
          AND source_tile_id = $source_tile_id
          AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'HERO');
      `,
      bind: {
        $tile_id: targetVillageTileId,
        $source_tile_id: sourceTileId,
      },
      schema: z.number(),
    });

    expect(heroVillageId).toBe(sourceVillageId);

    expect(reinforcedHeroAmount).toBe(1);
  });

  test('moves regular troop upkeep without charging animal reinforcements', async () => {
    using database = await prepareTestDatabase();

    const sourceVillageId = 1;
    const targetVillageId = 2;
    const troopWheatConsumption = 4;

    const sourceTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
      bind: { $village_id: sourceVillageId },
      schema: villageSchema.shape.tileId,
    })!;

    const targetVillageTileId = database.selectValue({
      sql: `
        SELECT v.tile_id AS tileId
        FROM villages v
        WHERE v.id = $village_id;
      `,
      bind: { $village_id: targetVillageId },
      schema: z.number(),
    })!;

    setTroopWheatProductionEffectValue(database, sourceVillageId, 12);
    setTroopWheatProductionEffectValue(database, targetVillageId, 3);

    const sourceEffectBefore = getTroopWheatProductionEffectValue(
      database,
      sourceVillageId,
    );

    const targetEffectBefore = getTroopWheatProductionEffectValue(
      database,
      targetVillageId,
    );

    const mockEvent = createTroopMovementReinforcementsEventMock({
      id: 2,
      startsAt: 1000,
      duration: 500,
      villageId: sourceVillageId,
      originTileId: sourceTileId,
      targetTileId: targetVillageTileId,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: troopWheatConsumption,
          tileId: sourceTileId,
          sourceTileId,
        },
        {
          unitId: 'WILD_BOAR',
          amount: 2,
          tileId: sourceTileId,
          sourceTileId,
        },
      ],
    });

    reinforcementMovementResolver.resolve(database, mockEvent, createEvents);

    expect(getTroopWheatProductionEffectValue(database, sourceVillageId)).toBe(
      sourceEffectBefore - troopWheatConsumption,
    );

    expect(getTroopWheatProductionEffectValue(database, targetVillageId)).toBe(
      targetEffectBefore + troopWheatConsumption,
    );
  });

  test('should keep troop wheatProduction effects on origin village when reinforcing an oasis', async () => {
    using database = await prepareTestDatabase();

    const sourceVillageId = 1;
    const owningVillageId = 2;
    const troopWheatConsumption = 4;

    const sourceTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
      bind: { $village_id: sourceVillageId },
      schema: villageSchema.shape.tileId,
    })!;

    const targetOasisTileId = database.selectValue({
      sql: 'SELECT tile_id FROM oasis WHERE village_id IS NULL LIMIT 1;',
      schema: z.number(),
    })!;

    database.exec({
      sql: 'UPDATE oasis SET village_id = $village_id WHERE tile_id = $tile_id;',
      bind: {
        $tile_id: targetOasisTileId,
        $village_id: owningVillageId,
      },
    });

    setTroopWheatProductionEffectValue(database, sourceVillageId, 12);
    setTroopWheatProductionEffectValue(database, owningVillageId, 3);

    const sourceEffectBefore = getTroopWheatProductionEffectValue(
      database,
      sourceVillageId,
    );

    const owningVillageEffectBefore = getTroopWheatProductionEffectValue(
      database,
      owningVillageId,
    );

    const mockEvent = createTroopMovementReinforcementsEventMock({
      id: 3,
      startsAt: 1000,
      duration: 500,
      villageId: sourceVillageId,
      originTileId: sourceTileId,
      targetTileId: targetOasisTileId,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: troopWheatConsumption,
          tileId: sourceTileId,
          sourceTileId,
        },
        {
          unitId: 'WILD_BOAR',
          amount: 2,
          tileId: sourceTileId,
          sourceTileId,
        },
      ],
    });

    reinforcementMovementResolver.resolve(database, mockEvent, createEvents);

    const reinforcedAmount = database.selectValue({
      sql: `
        SELECT amount
        FROM troops
        WHERE
          tile_id = $tile_id
          AND source_tile_id = $source_tile_id
          AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE');
      `,
      bind: {
        $source_tile_id: sourceTileId,
        $tile_id: targetOasisTileId,
      },
      schema: z.number(),
    });

    expect(reinforcedAmount).toBe(troopWheatConsumption);

    expect(getTroopWheatProductionEffectValue(database, sourceVillageId)).toBe(
      sourceEffectBefore,
    );

    expect(getTroopWheatProductionEffectValue(database, owningVillageId)).toBe(
      owningVillageEffectBefore,
    );
  });
});
