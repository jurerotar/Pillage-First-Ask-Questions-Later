import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
} from '@pillage-first/api/testing';
import { createTroopMovementRelocationEventMock } from '@pillage-first/mocks/event';
import {
  reportOutcomeSchema,
  reportTypeSchema,
} from '@pillage-first/types/models/report';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import { getCreationRules } from '../../../../utils/__tests__/event-resolver-helpers';
import { createEvents } from '../../../../utils/create-event';
import { removeTroops } from '../../../../utils/troops';
import { getVillageTileId } from '../../../../utils/village';
import { relocationMovementResolver } from '../troop-movement-relocation-resolver';
import {
  getTileIdByCoordinates,
  getTroopWheatProductionEffectValue,
  setTroopWheatProductionEffectValue,
} from './troop-movement-helpers';

describe('creation validation', () => {
  test('troopMovementRelocation - rejects the movement if target tile does not exist', async () => {
    using database = await prepareTestDatabase();

    expect(
      getCreationRules(
        database,
        createTroopMovementRelocationEventMock({
          targetTileId: getTileIdByCoordinates(database, { x: 2, y: 2 }),
        }),
      ).validate(Date.now()),
    ).toContain('Target tile does not exist');
  });

  test('troopMovementRelocation - rejects the movement if target tile is an occupied oasis', async () => {
    using database = await prepareTestDatabase();

    const { id: villageId } = getTestVillage(database);

    const targetTileId = database.selectValue({
      sql: `
        SELECT tile_id
        FROM oasis
        LIMIT 1;
      `,
      schema: z.number(),
    })!;

    database.exec({
      sql: `
        UPDATE oasis
        SET village_id = $village_id
        WHERE tile_id = $target_tile_id;
      `,
      bind: {
        $target_tile_id: targetTileId,
        $village_id: villageId,
      },
    });

    expect(
      getCreationRules(
        database,
        createTroopMovementRelocationEventMock({
          villageId,
          targetTileId,
        }),
      ).validate(Date.now()),
    ).toContain('Troops can not be relocated to oasis');
  });
});

describe('relocation movement', () => {
  test('should update hero village_id and hero effects tile_id upon relocation', async () => {
    using database = await prepareTestDatabase();

    const initialVillageId = 1;
    const targetVillageId = 2;
    const sourceTileId = getVillageTileId(database, initialVillageId);

    const targetTileId = database.selectValue({
      sql: 'SELECT tile_id AS tileId FROM villages WHERE id = $targetVillageId;',
      bind: { $targetVillageId: targetVillageId },
      schema: z.number(),
    })!;

    const mockEvent = createTroopMovementRelocationEventMock({
      id: 1,
      startsAt: 1000,
      duration: 500,
      villageId: initialVillageId,
      originTileId: sourceTileId,
      targetTileId,
      troops: [
        {
          unitId: 'HERO',
          amount: 1,
          tileId: sourceTileId,
          sourceTileId,
        },
      ],
    });

    removeTroops(database, mockEvent.troops);
    relocationMovementResolver.resolve(database, mockEvent, createEvents);

    // Verify hero village_id update
    const heroVillageId = database.selectValue({
      sql: 'SELECT village_id FROM heroes WHERE player_id = $player_id;',
      bind: { $player_id: 1 }, // Assuming PLAYER_ID is 1
      schema: z.number(),
    });

    expect(heroVillageId).toBe(targetVillageId);

    // Verify hero effects tile_id update
    const effectTileIds = database.selectValues({
      sql: "SELECT tile_id FROM effects WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero');",
      schema: z.number(),
    });

    expect(effectTileIds.length).toBeGreaterThan(0);

    for (const effect of effectTileIds) {
      expect(effect).toBe(targetTileId);
    }

    // Verify hero troop location update
    const heroTroopTileId = database.selectValue({
      sql: "SELECT tile_id FROM troops WHERE unit_id = (SELECT id FROM unit_ids WHERE unit = 'HERO');",
      schema: z.number(),
    })!;

    expect(heroTroopTileId).toBe(targetTileId);

    const movementReport = database.selectObject({
      sql: `
        SELECT r.village_id, r.timestamp,
          rti.report_type, roi.report_outcome, mr.origin_tile_id,
          mr.target_tile_id, mr.movement_type, ui.unit AS unit_id, mru.amount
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
        village_id: z.int(),
        timestamp: z.int(),
        report_type: reportTypeSchema,
        report_outcome: reportOutcomeSchema,
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
        movement_type: z.string(),
        unit_id: unitIdSchema,
        amount: z.int(),
      }),
    })!;

    expect(movementReport).toStrictEqual({
      village_id: initialVillageId,
      timestamp: mockEvent.resolvesAt,
      report_type: 'movement',
      report_outcome: 'troopMovement',
      origin_tile_id: mockEvent.originTileId,
      target_tile_id: targetTileId,
      movement_type: 'relocation',
      unit_id: 'HERO',
      amount: 1,
    });
  });

  test('should move troop wheatProduction effects from origin village to target village', async () => {
    using database = await prepareTestDatabase();

    const sourceVillageId = 1;
    const targetVillageId = 2;
    const troopWheatConsumption = 7;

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

    setTroopWheatProductionEffectValue(database, sourceVillageId, 20);
    setTroopWheatProductionEffectValue(database, targetVillageId, 5);

    const sourceEffectBefore = getTroopWheatProductionEffectValue(
      database,
      sourceVillageId,
    );

    const targetEffectBefore = getTroopWheatProductionEffectValue(
      database,
      targetVillageId,
    );

    const mockEvent = createTroopMovementRelocationEventMock({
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
      ],
    });

    relocationMovementResolver.resolve(database, mockEvent, createEvents);

    expect(getTroopWheatProductionEffectValue(database, sourceVillageId)).toBe(
      sourceEffectBefore - troopWheatConsumption,
    );

    expect(getTroopWheatProductionEffectValue(database, targetVillageId)).toBe(
      targetEffectBefore + troopWheatConsumption,
    );
  });
});
