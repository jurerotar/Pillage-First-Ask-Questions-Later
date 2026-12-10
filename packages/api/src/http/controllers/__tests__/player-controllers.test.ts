import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import { prepareTestDatabase } from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { resourceSchema } from '@pillage-first/types/models/resource';
import {
  oasisBonusTypeSchema,
  tileIdSchema,
} from '@pillage-first/types/models/tile';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  insertEffectQuery,
  selectWheatProductionEffectIdQuery,
} from '../../../queries/effect-queries';
import {
  getMe,
  getPlayerBySlug,
  getPlayerVillageListing,
  getPlayerVillagesWithPopulation,
  getSentReinforcementsByTile,
  getStationedTroopsByTile,
  getVillageUnitCount,
  getWoundedTroopsByVillage,
  relocateReinforcements,
  relocateSentReinforcements,
  renameVillage,
  returnReinforcements,
  returnSentReinforcements,
} from '../player-controllers';
import { createControllerArgs } from './utils/controller-args';

const getTroopSnapshot = (database: DbFacade) =>
  database.selectValue({
    sql: `
      SELECT json_group_array(json_array(tile_id, source_tile_id, unit_id, amount))
      FROM (SELECT tile_id, source_tile_id, unit_id, amount FROM troops ORDER BY tile_id, source_tile_id, unit_id);
    `,
    schema: z.string(),
  });

describe('player-controllers', () => {
  const playerId = PLAYER_ID;

  test('allows incoming relocation between villages of the same non-human player', async () => {
    using database = await prepareTestDatabase();

    const targetTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE player_id = $player_id LIMIT 1',
      bind: { $player_id: playerId },
      schema: villageSchema.shape.tileId,
    })!;

    const source = database.selectObject({
      sql: 'SELECT tile_id, player_id FROM villages WHERE player_id != $player_id LIMIT 1',
      bind: { $player_id: playerId },
      schema: z.object({
        tile_id: villageSchema.shape.tileId,
        player_id: villageSchema.shape.playerId,
      }),
    })!;

    database.exec({
      sql: 'UPDATE villages SET player_id = $owner WHERE tile_id = $tile_id',
      bind: { $owner: source.player_id, $tile_id: targetTileId },
    });

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES ($target, $source, (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'), 5)
        ON CONFLICT(tile_id, source_tile_id, unit_id) DO UPDATE SET amount = 5
      `,
      bind: { $target: targetTileId, $source: source.tile_id },
    });

    const stationed = getStationedTroopsByTile(
      database,
      createControllerArgs<'/tiles/:tileId/stationed-troops'>({
        path: { tileId: targetTileId },
      }),
    );

    expect(
      stationed.find((t) => t.sourceTileId === source.tile_id)?.canRelocate,
    ).toBe(true);

    const sent = getSentReinforcementsByTile(
      database,
      createControllerArgs<'/tiles/:tileId/sent-reinforcements'>({
        path: { tileId: source.tile_id },
      }),
    );

    expect(
      sent.find((entry) => entry.village.tileId === targetTileId)?.canRelocate,
    ).toBe(true);

    relocateReinforcements(
      database,
      createControllerArgs<'/tiles/:tileId/relocate-reinforcements', 'post'>({
        path: { tileId: targetTileId },
        body: {
          sourceTileId: source.tile_id,
          troops: [{ unitId: 'LEGIONNAIRE', amount: 2 }],
        },
      }),
    );

    expect(
      database.selectValue({
        sql: `
          SELECT amount
          FROM troops
          WHERE
            tile_id = $target
            AND source_tile_id = $source
            AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE')
        `,
        bind: { $target: targetTileId, $source: source.tile_id },
        schema: z.number(),
      }),
    ).toBe(3);
  });

  test('allows outgoing relocation between villages of the same non-human player', async () => {
    using database = await prepareTestDatabase();

    const targetTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE player_id = $player_id LIMIT 1',
      bind: { $player_id: playerId },
      schema: villageSchema.shape.tileId,
    })!;

    const source = database.selectObject({
      sql: 'SELECT tile_id, player_id FROM villages WHERE player_id != $player_id LIMIT 1',
      bind: { $player_id: playerId },
      schema: z.object({
        tile_id: villageSchema.shape.tileId,
        player_id: villageSchema.shape.playerId,
      }),
    })!;

    database.exec({
      sql: 'UPDATE villages SET player_id = $owner WHERE tile_id = $tile_id',
      bind: { $owner: source.player_id, $tile_id: targetTileId },
    });

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES ($target, $source, (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'), 5)
        ON CONFLICT(tile_id, source_tile_id, unit_id) DO UPDATE SET amount = 5
      `,
      bind: { $target: targetTileId, $source: source.tile_id },
    });

    const stationed = getStationedTroopsByTile(
      database,
      createControllerArgs<'/tiles/:tileId/stationed-troops'>({
        path: { tileId: targetTileId },
      }),
    );

    expect(
      stationed.find((t) => t.sourceTileId === source.tile_id)?.canRelocate,
    ).toBe(true);

    const sent = getSentReinforcementsByTile(
      database,
      createControllerArgs<'/tiles/:tileId/sent-reinforcements'>({
        path: { tileId: source.tile_id },
      }),
    );

    expect(
      sent.find((entry) => entry.village.tileId === targetTileId)?.canRelocate,
    ).toBe(true);

    relocateSentReinforcements(
      database,
      createControllerArgs<
        '/tiles/:tileId/relocate-sent-reinforcements',
        'post'
      >({
        path: { tileId: source.tile_id },
        body: {
          stationedTileId: targetTileId,
          troops: [{ unitId: 'LEGIONNAIRE', amount: 2 }],
        },
      }),
    );

    expect(
      database.selectValue({
        sql: `
          SELECT amount
          FROM troops
          WHERE
            tile_id = $target
            AND source_tile_id = $source
            AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE')
        `,
        bind: { $target: targetTileId, $source: source.tile_id },
        schema: z.number(),
      }),
    ).toBe(3);
  });

  test('rejects incoming relocation involving another player without changing troops', async () => {
    using database = await prepareTestDatabase();

    const ownTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE player_id = $player_id LIMIT 1',
      bind: { $player_id: playerId },
      schema: villageSchema.shape.tileId,
    })!;

    const otherTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE player_id != $player_id LIMIT 1',
      bind: { $player_id: playerId },
      schema: villageSchema.shape.tileId,
    })!;

    expect(otherTileId).toBeTypeOf('number');

    const tileId = ownTileId;

    const sourceTileId = otherTileId;

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES ($tile_id, $source_tile_id,
          (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'), 5)
        ON CONFLICT(tile_id, source_tile_id, unit_id) DO UPDATE SET amount = 5
      `,
      bind: { $tile_id: tileId, $source_tile_id: sourceTileId },
    });

    const stationed = getStationedTroopsByTile(
      database,
      createControllerArgs<'/tiles/:tileId/stationed-troops'>({
        path: { tileId },
      }),
    );

    expect(
      stationed.find((t) => t.sourceTileId === sourceTileId)?.canRelocate,
    ).toBe(false);

    const sent = getSentReinforcementsByTile(
      database,
      createControllerArgs<'/tiles/:tileId/sent-reinforcements'>({
        path: { tileId: sourceTileId },
      }),
    );

    expect(
      sent.find((entry) => entry.village.tileId === tileId)?.canRelocate,
    ).toBe(false);

    const before = getTroopSnapshot(database);

    expect(() => {
      relocateReinforcements(
        database,
        createControllerArgs<'/tiles/:tileId/relocate-reinforcements', 'post'>({
          path: { tileId: ownTileId },
          body: {
            sourceTileId: otherTileId,
            troops: [{ unitId: 'LEGIONNAIRE', amount: 2 }],
          },
        }),
      );
    }).toThrow(
      'Reinforcements can only be relocated between villages of the same player',
    );

    expect(getTroopSnapshot(database)).toEqual(before);
  });

  test('rejects outgoing relocation involving another player without changing troops', async () => {
    using database = await prepareTestDatabase();

    const ownTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE player_id = $player_id LIMIT 1',
      bind: { $player_id: playerId },
      schema: villageSchema.shape.tileId,
    })!;

    const otherTileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages WHERE player_id != $player_id LIMIT 1',
      bind: { $player_id: playerId },
      schema: villageSchema.shape.tileId,
    })!;

    expect(otherTileId).toBeTypeOf('number');

    const tileId = otherTileId;

    const sourceTileId = ownTileId;

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES ($tile_id, $source_tile_id,
          (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'), 5)
        ON CONFLICT(tile_id, source_tile_id, unit_id) DO UPDATE SET amount = 5
      `,
      bind: { $tile_id: tileId, $source_tile_id: sourceTileId },
    });

    const stationed = getStationedTroopsByTile(
      database,
      createControllerArgs<'/tiles/:tileId/stationed-troops'>({
        path: { tileId },
      }),
    );

    expect(
      stationed.find((t) => t.sourceTileId === sourceTileId)?.canRelocate,
    ).toBe(false);

    const sent = getSentReinforcementsByTile(
      database,
      createControllerArgs<'/tiles/:tileId/sent-reinforcements'>({
        path: { tileId: sourceTileId },
      }),
    );

    expect(
      sent.find((entry) => entry.village.tileId === tileId)?.canRelocate,
    ).toBe(false);

    const before = getTroopSnapshot(database);

    expect(() => {
      relocateSentReinforcements(
        database,
        createControllerArgs<
          '/tiles/:tileId/relocate-sent-reinforcements',
          'post'
        >({
          path: { tileId: ownTileId },
          body: {
            stationedTileId: otherTileId,
            troops: [{ unitId: 'LEGIONNAIRE', amount: 2 }],
          },
        }),
      );
    }).toThrow(
      'Reinforcements can only be relocated between villages of the same player',
    );

    expect(getTroopSnapshot(database)).toEqual(before);
  });

  const getTroopWheatProductionEffectValue = (
    database: DbFacade,
    villageId: number,
  ) =>
    database.selectValue({
      sql: `
        SELECT e.value
        FROM effects e
          JOIN effect_ids ei ON e.effect_id = ei.id
        WHERE
          e.tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
          AND ei.effect = 'wheatProduction';
      `,
      bind: { $village_id: villageId },
      schema: z.number(),
    })!;

  const setTroopWheatProductionEffectValue = (
    database: DbFacade,
    villageId: number,
    value: number,
  ) => {
    const wheatEffectId = database.selectValue({
      sql: selectWheatProductionEffectIdQuery,
      schema: z.number(),
    })!;

    database.exec({
      sql: `
        DELETE
        FROM effects
        WHERE
          tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
          AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
          AND effect_id = $effect_id;
      `,
      bind: { $village_id: villageId, $effect_id: wheatEffectId },
    });

    database.exec({
      sql: insertEffectQuery,
      bind: {
        $effect_id: wheatEffectId,
        $value: value,
        $type: 'base',
        $scope: 'village',
        $source: 'troops',
        $tile_id: database.selectValue({
          sql: 'SELECT tile_id FROM villages WHERE id = $village_id',
          bind: { $village_id: villageId },
          schema: villageSchema.shape.tileId,
        })!,
        $source_specifier: null,
      },
    });
  };

  test('getMe should return current player details', async () => {
    using database = await prepareTestDatabase();

    const player = getMe(database, createControllerArgs<'/me'>({}));

    expect(player).toMatchObject({ id: playerId });
  });

  test('getPlayerVillageListing should return village listing for a player', async () => {
    using database = await prepareTestDatabase();

    const result = getPlayerVillageListing(
      database,
      createControllerArgs<'/me/villages'>({
        context: { playerId },
      }),
    );

    expect(result).toBeDefined();
    expect(result.length).toBeGreaterThan(0);
    expect(result[0]).toHaveProperty('id');
    expect(result[0]).toHaveProperty('tileId');
    expect(result[0]).toHaveProperty('coordinates');
    expect(result[0].coordinates).toHaveProperty('x');
    expect(result[0].coordinates).toHaveProperty('y');
    expect(result[0]).toHaveProperty('population');
    expect(result[0]).toHaveProperty('resourceFieldComposition');
  });

  test('getPlayerVillagesWithPopulation should return correct population (only counting building base effects)', async () => {
    using database = await prepareTestDatabase();

    const village = database.selectObject({
      sql: 'SELECT id, tile_id, player_id FROM villages WHERE player_id = $player_id LIMIT 1',
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
        player_id: villageSchema.shape.playerId,
      }),
    })!;

    const wheatEffectId = database.selectValue({
      sql: selectWheatProductionEffectIdQuery,
      schema: z.number(),
    })!;

    // Clear existing effects for this village
    database.exec({
      sql: 'DELETE FROM effects WHERE tile_id = $tile_id',
      bind: { $tile_id: village.tile_id },
    });

    // Seed various effects
    const effects = [
      {
        value: -400,
        type: 'base',
        scope: 'village',
        source: 'building',
        source_specifier: 0,
      },
      {
        value: 150,
        type: 'base',
        scope: 'village',
        source: 'troops',
        source_specifier: null,
      },
    ];

    for (const effect of effects) {
      database.exec({
        sql: insertEffectQuery,
        bind: {
          $effect_id: wheatEffectId,
          $value: effect.value,
          $type: effect.type,
          $scope: effect.scope,
          $source: effect.source,
          $tile_id: village.tile_id,
          $source_specifier: effect.source_specifier,
        },
      });
    }

    const result = getPlayerVillagesWithPopulation(
      database,
      createControllerArgs<'/players/:playerId/villages'>({
        path: { playerId: village.player_id },
      }),
    );

    const testVillage = result.find((v) => v.id === village.id)!;

    expect(testVillage.population).toBe(400);
  });

  test('getPlayerVillagesWithPopulation should include all occupied oasis for each village', async () => {
    using database = await prepareTestDatabase();

    const village = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const oases = database.selectObjects({
      sql: `
        SELECT
          o.tile_id,
          COALESCE(
            MAX(CASE WHEN ri.resource <> 'wheat' THEN ri.resource END),
            MAX(ri.resource)
          ) AS resource,
          CASE
            WHEN COUNT(*) = 1 AND MAX(o.bonus) = 25 THEN 1
            WHEN COUNT(*) = 2 AND MIN(o.bonus) = 25 AND MAX(o.bonus) = 25 THEN 2
            WHEN COUNT(*) = 1 AND MAX(o.bonus) = 50 THEN 3
            ELSE NULL
          END AS bonus_type
        FROM oasis o
          JOIN resource_ids ri ON ri.id = o.resource_id
        GROUP BY o.tile_id
        ORDER BY o.tile_id
        LIMIT 2
      `,
      schema: z.strictObject({
        tile_id: tileIdSchema,
        resource: resourceSchema,
        bonus_type: oasisBonusTypeSchema,
      }),
    });

    database.exec({
      sql: 'UPDATE oasis SET village_id = NULL;',
    });

    for (const oasis of oases) {
      database.exec({
        sql: `
          UPDATE oasis
          SET village_id = $village_id
          WHERE tile_id = $tile_id;
        `,
        bind: {
          $tile_id: oasis.tile_id,
          $village_id: village.id,
        },
      });
    }

    const result = getPlayerVillagesWithPopulation(
      database,
      createControllerArgs<'/players/:playerId/villages'>({
        path: { playerId },
      }),
    );

    const testVillage = result.find(({ id }) => id === village.id)!;

    expect(testVillage.occupiedOasis).toHaveLength(oases.length);

    for (const oasis of oases) {
      const occupiedOasis = testVillage.occupiedOasis.find(
        ({ id }) => id === oasis.tile_id,
      );

      expect(occupiedOasis).toBeDefined();
      expect(occupiedOasis!.resource).toBe(oasis.resource);
      expect(occupiedOasis!.bonusType).toBe(oasis.bonus_type);
    }
  });

  test('getStationedTroopsByTile should return stationed troops by tile', async () => {
    using database = await prepareTestDatabase();

    const village = database.selectObject({
      sql: 'SELECT id, tile_id FROM villages WHERE player_id = $player_id LIMIT 1',
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const troops = getStationedTroopsByTile(
      database,
      createControllerArgs<'/tiles/:tileId/stationed-troops'>({
        path: { tileId: village.tile_id },
      }),
    );

    expect(troops.length).toBeGreaterThan(0);
    expect(troops).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          tileId: village.tile_id,
          unitId: expect.any(String),
          amount: expect.any(Number),
        }),
      ]),
    );
  });

  test('getVillageUnitCount should count stored and moving troops from the village', async () => {
    using database = await prepareTestDatabase();

    const village = database.selectObject({
      sql: 'SELECT id, tile_id FROM villages WHERE player_id = $player_id LIMIT 1',
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const otherTileId = database.selectValue({
      sql: 'SELECT id FROM tiles WHERE id != $tile_id LIMIT 1;',
      bind: { $tile_id: village.tile_id },
      schema: tileIdSchema,
    })!;

    const foreignSourceTileId = database.selectValue({
      sql: `
        SELECT tile_id
        FROM villages
        WHERE tile_id != $tile_id
        LIMIT 1;
      `,
      bind: { $tile_id: village.tile_id },
      schema: villageSchema.shape.tileId,
    })!;

    database.exec({
      sql: `
        DELETE FROM troops
        WHERE unit_id IN (
          SELECT id
          FROM unit_ids
          WHERE unit IN ('LEGIONNAIRE', 'PRAETORIAN')
        );
      `,
    });

    database.exec({
      sql: `
        DELETE FROM events
        WHERE JSON_TYPE(meta, '$.troops') = 'array';
      `,
    });

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES
          (
            $village_tile_id,
            $village_tile_id,
            (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'),
            3
          ),
          (
            $other_tile_id,
            $village_tile_id,
            (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'),
            4
          ),
          (
            $village_tile_id,
            $foreign_source_tile_id,
            (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'),
            5
          ),
          (
            $other_tile_id,
            $village_tile_id,
            (SELECT id FROM unit_ids WHERE unit = 'PRAETORIAN'),
            8
          );
      `,
      bind: {
        $village_tile_id: village.tile_id,
        $other_tile_id: otherTileId,
        $foreign_source_tile_id: foreignSourceTileId,
      },
    });

    database.exec({
      sql: `
        INSERT INTO events (type, starts_at, duration, village_id, meta)
        VALUES
          (
            'troopMovementRaid',
            0,
            100,
            $village_id,
            $legionnaire_movement_meta
          ),
          (
            'troopMovementRaid',
            0,
            100,
            $village_id,
            $foreign_movement_meta
          ),
          (
            'gatherersHutGatheringTrip',
            0,
            100,
            $village_id,
            $praetorian_movement_meta
          );
      `,
      bind: {
        $village_id: village.id,
        $legionnaire_movement_meta: JSON.stringify({
          troops: [
            {
              unitId: 'LEGIONNAIRE',
              amount: 6,
              tileId: village.tile_id,
              sourceTileId: village.tile_id,
            },
          ],
        }),
        $foreign_movement_meta: JSON.stringify({
          troops: [
            {
              unitId: 'LEGIONNAIRE',
              amount: 7,
              tileId: foreignSourceTileId,
              sourceTileId: foreignSourceTileId,
            },
          ],
        }),
        $praetorian_movement_meta: JSON.stringify({
          troops: [
            {
              unitId: 'PRAETORIAN',
              amount: 2,
              tileId: village.tile_id,
              sourceTileId: village.tile_id,
            },
          ],
        }),
      },
    });

    const legionnaireResult = getVillageUnitCount(
      database,
      createControllerArgs<'/villages/:villageId/units/:unitId/counts'>({
        path: { villageId: village.id, unitId: 'LEGIONNAIRE' },
      }),
    );

    expect(legionnaireResult).toStrictEqual({
      atHome: 3,
      inTransit: 6,
      stationedAway: 4,
    });

    const praetorianResult = getVillageUnitCount(
      database,
      createControllerArgs<'/villages/:villageId/units/:unitId/counts'>({
        path: { villageId: village.id, unitId: 'PRAETORIAN' },
      }),
    );

    expect(praetorianResult).toStrictEqual({
      atHome: 0,
      inTransit: 2,
      stationedAway: 8,
    });
  });

  test('getWoundedTroopsByVillage should materialize wounded troop decay before returning rows', async () => {
    using database = await prepareTestDatabase();

    try {
      const villageId = database.selectValue({
        sql: 'SELECT id FROM villages WHERE player_id = $player_id LIMIT 1;',
        bind: { $player_id: playerId },
        schema: villageSchema.shape.id,
      })!;

      vi.useFakeTimers();
      vi.setSystemTime(new Date(2 * 24 * 60 * 60 * 1000));

      database.exec({
        sql: `
          DELETE FROM wounded_troops
          WHERE
            village_id = $village_id
            AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE');
        `,
        bind: { $village_id: villageId },
      });

      database.exec({
        sql: `
          INSERT INTO wounded_troops (village_id, unit_id, amount, updated_at)
          VALUES (
            $village_id,
            (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'),
            100,
            0
          );
        `,
        bind: { $village_id: villageId },
      });

      const result = getWoundedTroopsByVillage(
        database,
        createControllerArgs<'/villages/:villageId/wounded-troops'>({
          path: { villageId },
        }),
      );

      expect(
        result.find(({ unitId }) => unitId === 'LEGIONNAIRE')?.amount,
      ).toBe(81);

      const storedAmount = database.selectValue({
        sql: `
          SELECT amount
          FROM wounded_troops
          WHERE
            village_id = $village_id
            AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE');
        `,
        bind: { $village_id: villageId },
        schema: z.number(),
      });

      expect(storedAmount).toBe(81);
    } finally {
      vi.useRealTimers();
    }
  });

  test('getSentReinforcementsByTile should group current tile reinforcements by stationed village', async () => {
    using database = await prepareTestDatabase();

    const sourceVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const targetTileId = database.selectValue({
      sql: `
        SELECT id
        FROM tiles
        WHERE id != $source_tile_id
          AND id NOT IN (SELECT tile_id FROM villages)
        ORDER BY id
        LIMIT 1
      `,
      bind: { $source_tile_id: sourceVillage.tile_id },
      schema: tileIdSchema,
    })!;

    database.selectValue({
      sql: `
        INSERT INTO villages (name, slug, tile_id, player_id)
        VALUES ($name, $slug, $tile_id, $player_id)
        RETURNING id
      `,
      bind: {
        $name: 'Stationed Target Village',
        $slug: `stationed-target-${Date.now()}`,
        $tile_id: targetTileId,
        $player_id: playerId,
      },
      schema: villageSchema.shape.id,
    })!;

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES
          ($tile_id, $source_tile_id, (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'), 5),
          ($tile_id, $source_tile_id, (SELECT id FROM unit_ids WHERE unit = 'PRAETORIAN'), 2)
      `,
      bind: {
        $tile_id: targetTileId,
        $source_tile_id: sourceVillage.tile_id,
      },
    });

    const result = getSentReinforcementsByTile(
      database,
      createControllerArgs<'/tiles/:tileId/sent-reinforcements'>({
        path: { tileId: sourceVillage.tile_id },
      }),
    );

    expect(result).toHaveLength(1);
    expect(result[0].village.tileId).toBe(targetTileId);
    expect(result[0].canRelocate).toBe(true);
    expect(result[0].troops.every((troop) => troop.canRelocate)).toBe(true);

    const stationed = getStationedTroopsByTile(
      database,
      createControllerArgs<'/tiles/:tileId/stationed-troops'>({
        path: { tileId: targetTileId },
      }),
    );

    expect(
      stationed
        .filter((troop) => troop.sourceTileId === sourceVillage.tile_id)
        .every((troop) => troop.canRelocate),
    ).toBe(true);
    expect(result[0].troops).toHaveLength(2);
    expect(
      result[0].troops.map(({ unitId }) => unitId).toSorted(),
    ).toStrictEqual(['LEGIONNAIRE', 'PRAETORIAN']);
  });

  test('renameVillage should rename a village', async () => {
    using database = await prepareTestDatabase();

    const villageId = database.selectValue({
      sql: 'SELECT id FROM villages WHERE player_id = $player_id LIMIT 1',
      bind: { $player_id: playerId },
      schema: villageSchema.shape.id,
    })!;

    renameVillage(
      database,
      createControllerArgs<'/villages/:villageId', 'patch'>({
        path: { villageId },
        body: { name: 'New Village Name' },
      }),
    );

    expect(
      database.selectValue({
        sql: 'SELECT name FROM villages WHERE id = $village_id;',
        bind: { $village_id: villageId },
        schema: villageSchema.shape.name,
      }),
    ).toBe('New Village Name');
  });

  test('relocateReinforcements should properly relocate troops from source reinforcement to village troops', async () => {
    using database = await prepareTestDatabase();

    const targetVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const sourceTileId = database.selectValue({
      sql: `
        SELECT id
        FROM tiles
        WHERE id != $target_tile_id
          AND id NOT IN (SELECT tile_id FROM villages)
        ORDER BY id
        LIMIT 1
      `,
      bind: { $target_tile_id: targetVillage.tile_id },
      schema: tileIdSchema,
    })!;

    const sourceVillageId = database.selectValue({
      sql: `
        INSERT INTO villages (name, slug, tile_id, player_id)
        VALUES ($name, $slug, $tile_id, $player_id)
        RETURNING id
      `,
      bind: {
        $name: 'Relocation Source Village',
        $slug: `relocation-source-${Date.now()}`,
        $tile_id: sourceTileId,
        $player_id: playerId,
      },
      schema: villageSchema.shape.id,
    })!;

    database.exec({
      sql: `
        INSERT INTO resource_sites (tile_id, wood, clay, iron, wheat, updated_at)
        VALUES
          ($target_tile_id, 750, 750, 750, 750, $updated_at),
          ($source_tile_id, 750, 750, 750, 750, $updated_at)
        ON CONFLICT(tile_id) DO NOTHING
      `,
      bind: {
        $target_tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
        $updated_at: Date.now(),
      },
    });

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES (
          $tile_id,
          $source_tile_id,
          (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'),
          $amount
        )
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
        $amount: 10,
      },
    });

    relocateReinforcements(
      database,
      createControllerArgs<'/tiles/:tileId/relocate-reinforcements', 'post'>({
        path: { tileId: targetVillage.tile_id },
        body: {
          sourceTileId,
          troops: [{ unitId: 'LEGIONNAIRE', amount: 4 }],
        },
      }),
    );

    const sourceReinforcementAmount = database.selectValue({
      sql: `
        SELECT t.amount
        FROM troops t
          JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE
          t.tile_id = $tile_id
          AND t.source_tile_id = $source_tile_id
          AND ui.unit = 'LEGIONNAIRE'
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
      },
      schema: z.number().nullable(),
    });

    const villageTroopsAmount = database.selectValue({
      sql: `
        SELECT t.amount
        FROM troops t
          JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE
          t.tile_id = $tile_id
          AND t.source_tile_id = $source_tile_id
          AND ui.unit = 'LEGIONNAIRE'
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: targetVillage.tile_id,
      },
      schema: z.number().nullable(),
    });

    expect(sourceReinforcementAmount).toBe(6);
    expect(villageTroopsAmount).toBe(4);
    expect(sourceVillageId).toBeGreaterThan(0);
  });

  test('relocateReinforcements should delete the reinforcement row when moving the full remaining amount', async () => {
    using database = await prepareTestDatabase();

    const targetVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const sourceTileId = database.selectValue({
      sql: `
        SELECT id
        FROM tiles
        WHERE id != $target_tile_id
          AND id NOT IN (SELECT tile_id FROM villages)
        ORDER BY id
        LIMIT 1
      `,
      bind: { $target_tile_id: targetVillage.tile_id },
      schema: tileIdSchema,
    })!;

    database.selectValue({
      sql: `
        INSERT INTO villages (name, slug, tile_id, player_id)
        VALUES ($name, $slug, $tile_id, $player_id)
        RETURNING id
      `,
      bind: {
        $name: 'Exact Relocation Source Village',
        $slug: `exact-relocation-source-${Date.now()}`,
        $tile_id: sourceTileId,
        $player_id: playerId,
      },
      schema: villageSchema.shape.id,
    })!;

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES (
          $tile_id,
          $source_tile_id,
          (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'),
          $amount
        )
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
        $amount: 3,
      },
    });

    relocateReinforcements(
      database,
      createControllerArgs<'/tiles/:tileId/relocate-reinforcements', 'post'>({
        path: { tileId: targetVillage.tile_id },
        body: {
          sourceTileId,
          troops: [{ unitId: 'LEGIONNAIRE', amount: 3 }],
        },
      }),
    );

    const sourceReinforcementCount = database.selectValue({
      sql: `
        SELECT COUNT(*)
        FROM troops t
          JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE
          t.tile_id = $tile_id
          AND t.source_tile_id = $source_tile_id
          AND ui.unit = 'LEGIONNAIRE'
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
      },
      schema: z.number(),
    });

    const villageTroopsAmount = database.selectValue({
      sql: `
        SELECT t.amount
        FROM troops t
          JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE
          t.tile_id = $tile_id
          AND t.source_tile_id = $source_tile_id
          AND ui.unit = 'LEGIONNAIRE'
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: targetVillage.tile_id,
      },
      schema: z.number().nullable(),
    });

    expect(sourceReinforcementCount).toBe(0);
    expect(villageTroopsAmount).toBe(3);
  });

  test('relocateReinforcements should reject reinforcements from an oasis', async () => {
    using database = await prepareTestDatabase();

    const targetVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const sourceTileId = database.selectValue({
      sql: `
        SELECT tile_id
        FROM oasis
        WHERE tile_id != $target_tile_id
        ORDER BY tile_id
        LIMIT 1
      `,
      bind: { $target_tile_id: targetVillage.tile_id },
      schema: z.number(),
    })!;

    database.exec({
      sql: `
        UPDATE oasis
        SET village_id = $village_id
        WHERE tile_id = $tile_id
      `,
      bind: {
        $tile_id: sourceTileId,
        $village_id: targetVillage.id,
      },
    });

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES (
          $tile_id,
          $source_tile_id,
          (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'),
          $amount
        )
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
        $amount: 5,
      },
    });

    expect(() =>
      relocateReinforcements(
        database,
        createControllerArgs<'/tiles/:tileId/relocate-reinforcements', 'post'>({
          path: { tileId: targetVillage.tile_id },
          body: {
            sourceTileId,
            troops: [{ unitId: 'LEGIONNAIRE', amount: 2 }],
          },
        }),
      ),
    ).toThrow('Reinforcements from oases cannot be relocated');

    const sourceReinforcementAmount = database.selectValue({
      sql: `
        SELECT t.amount
        FROM troops t
          JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE
          t.tile_id = $tile_id
          AND t.source_tile_id = $source_tile_id
          AND ui.unit = 'LEGIONNAIRE'
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
      },
      schema: z.number().nullable(),
    });

    const relocatedCount = database.selectValue({
      sql: `
        SELECT COUNT(*)
        FROM troops t
          JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE
          t.tile_id = $tile_id
          AND t.source_tile_id = $source_tile_id
          AND ui.unit = 'LEGIONNAIRE'
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: targetVillage.tile_id,
      },
      schema: z.number(),
    });

    expect(sourceReinforcementAmount).toBe(5);
    expect(relocatedCount).toBe(0);
  });

  test('returnReinforcements should create return event and remove troops from reinforcements', async () => {
    using database = await prepareTestDatabase();

    const targetVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const sourceTileId = database.selectValue({
      sql: `
        SELECT id
        FROM tiles
        WHERE id != $target_tile_id
          AND id NOT IN (SELECT tile_id FROM villages)
        ORDER BY id
        LIMIT 1
      `,
      bind: { $target_tile_id: targetVillage.tile_id },
      schema: tileIdSchema,
    })!;

    const sourceVillageId = database.selectValue({
      sql: `
        INSERT INTO villages (name, slug, tile_id, player_id)
        VALUES ($name, $slug, $tile_id, $player_id)
        RETURNING id
      `,
      bind: {
        $name: 'Return Source Village',
        $slug: `return-source-${Date.now()}`,
        $tile_id: sourceTileId,
        $player_id: playerId,
      },
      schema: villageSchema.shape.id,
    })!;

    database.exec({
      sql: `
        INSERT INTO resource_sites (tile_id, wood, clay, iron, wheat, updated_at)
        VALUES ($tile_id, 750, 750, 750, 750, $updated_at)
        ON CONFLICT(tile_id) DO NOTHING
      `,
      bind: {
        $tile_id: sourceTileId,
        $updated_at: Date.now(),
      },
    });

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES (
          $tile_id,
          $source_tile_id,
          (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'),
          $amount
        )
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
        $amount: 10,
      },
    });

    setTroopWheatProductionEffectValue(database, targetVillage.id, 10);
    setTroopWheatProductionEffectValue(database, sourceVillageId, 2);

    const targetTroopWheatEffectBefore = getTroopWheatProductionEffectValue(
      database,
      targetVillage.id,
    );

    const sourceTroopWheatEffectBefore = getTroopWheatProductionEffectValue(
      database,
      sourceVillageId,
    );

    returnReinforcements(
      database,
      createControllerArgs<'/tiles/:tileId/return-reinforcements', 'post'>({
        path: { tileId: targetVillage.tile_id },
        body: {
          sourceTileId,
          troops: [{ unitId: 'LEGIONNAIRE', amount: 4 }],
        },
      }),
    );

    const sourceReinforcementAmount = database.selectValue({
      sql: `
        SELECT t.amount
        FROM troops t
          JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE
          t.tile_id = $tile_id
          AND t.source_tile_id = $source_tile_id
          AND ui.unit = 'LEGIONNAIRE'
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
      },
      schema: z.number().nullable(),
    });

    const returnEvent = database.selectObject({
      sql: `
        SELECT
          type,
          JSON_EXTRACT(meta, '$.troops[0].unitId') AS unit_id,
          JSON_EXTRACT(meta, '$.troops[0].amount') AS amount,
          JSON_EXTRACT(meta, '$.originTileId') AS origin_tile_id,
          JSON_EXTRACT(meta, '$.targetTileId') AS target_tile_id,
          JSON_EXTRACT(meta, '$.originalMovementType') AS original_movement_type
        FROM events
        WHERE type = 'troopMovementReturn'
        ORDER BY id DESC
        LIMIT 1
      `,
      schema: z.strictObject({
        type: z.string(),
        unit_id: unitIdSchema,
        amount: z.number(),
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
        original_movement_type: z.string(),
      }),
    })!;

    expect(sourceReinforcementAmount).toBe(6);
    expect(getTroopWheatProductionEffectValue(database, targetVillage.id)).toBe(
      targetTroopWheatEffectBefore - 4,
    );
    expect(getTroopWheatProductionEffectValue(database, sourceVillageId)).toBe(
      sourceTroopWheatEffectBefore + 4,
    );
    expect(returnEvent).not.toBeNull();
    expect(returnEvent.type).toBe('troopMovementReturn');
    expect(returnEvent.unit_id).toBe('LEGIONNAIRE');
    expect(returnEvent.amount).toBe(4);
    expect(returnEvent.origin_tile_id).toBe(targetVillage.tile_id);
    expect(returnEvent.target_tile_id).toBe(sourceTileId);
    expect(returnEvent.original_movement_type).toBe(
      'troopMovementReturnReinforcements',
    );
  });

  test('returnReinforcements should delete the reinforcement row when returning the full remaining amount', async () => {
    using database = await prepareTestDatabase();

    const targetVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const sourceTileId = database.selectValue({
      sql: `
        SELECT id
        FROM tiles
        WHERE id != $target_tile_id
          AND id NOT IN (SELECT tile_id FROM villages)
        ORDER BY id
        LIMIT 1
      `,
      bind: { $target_tile_id: targetVillage.tile_id },
      schema: tileIdSchema,
    })!;

    database.selectValue({
      sql: `
        INSERT INTO villages (name, slug, tile_id, player_id)
        VALUES ($name, $slug, $tile_id, $player_id)
        RETURNING id
      `,
      bind: {
        $name: 'Exact Return Source Village',
        $slug: `exact-return-source-${Date.now()}`,
        $tile_id: sourceTileId,
        $player_id: playerId,
      },
      schema: villageSchema.shape.id,
    })!;

    database.exec({
      sql: `
        INSERT INTO resource_sites (tile_id, wood, clay, iron, wheat, updated_at)
        VALUES ($tile_id, 750, 750, 750, 750, $updated_at)
        ON CONFLICT(tile_id) DO NOTHING
      `,
      bind: {
        $tile_id: sourceTileId,
        $updated_at: Date.now(),
      },
    });

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES (
          $tile_id,
          $source_tile_id,
          (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'),
          $amount
        )
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
        $amount: 3,
      },
    });

    returnReinforcements(
      database,
      createControllerArgs<'/tiles/:tileId/return-reinforcements', 'post'>({
        path: { tileId: targetVillage.tile_id },
        body: {
          sourceTileId,
          troops: [{ unitId: 'LEGIONNAIRE', amount: 3 }],
        },
      }),
    );

    const sourceReinforcementCount = database.selectValue({
      sql: `
        SELECT COUNT(*)
        FROM troops t
          JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE
          t.tile_id = $tile_id
          AND t.source_tile_id = $source_tile_id
          AND ui.unit = 'LEGIONNAIRE'
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
      },
      schema: z.number(),
    });

    const returnEvent = database.selectObject({
      sql: `
        SELECT
          type,
          JSON_EXTRACT(meta, '$.troops[0].unitId') AS unit_id,
          JSON_EXTRACT(meta, '$.troops[0].amount') AS amount
        FROM events
        WHERE type = 'troopMovementReturn'
        ORDER BY id DESC
        LIMIT 1
      `,
      schema: z.strictObject({
        type: z.string(),
        unit_id: unitIdSchema,
        amount: z.number(),
      }),
    })!;

    expect(sourceReinforcementCount).toBe(0);
    expect(returnEvent.type).toBe('troopMovementReturn');
    expect(returnEvent.unit_id).toBe('LEGIONNAIRE');
    expect(returnEvent.amount).toBe(3);
  });

  test('returnReinforcements should reject more troops than are stationed', async () => {
    using database = await prepareTestDatabase();

    const targetVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const sourceTileId = database.selectValue({
      sql: `
        SELECT id
        FROM tiles
        WHERE id != $target_tile_id
          AND id NOT IN (SELECT tile_id FROM villages)
        ORDER BY id
        LIMIT 1
      `,
      bind: { $target_tile_id: targetVillage.tile_id },
      schema: tileIdSchema,
    })!;

    database.selectValue({
      sql: `
        INSERT INTO villages (name, slug, tile_id, player_id)
        VALUES ($name, $slug, $tile_id, $player_id)
        RETURNING id
      `,
      bind: {
        $name: 'Over Return Source Village',
        $slug: `over-return-source-${Date.now()}`,
        $tile_id: sourceTileId,
        $player_id: playerId,
      },
      schema: villageSchema.shape.id,
    })!;

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES (
          $tile_id,
          $source_tile_id,
          (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'),
          3
        )
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
      },
    });

    expect(() =>
      returnReinforcements(
        database,
        createControllerArgs<'/tiles/:tileId/return-reinforcements', 'post'>({
          path: { tileId: targetVillage.tile_id },
          body: {
            sourceTileId,
            troops: [{ unitId: 'LEGIONNAIRE', amount: 4 }],
          },
        }),
      ),
    ).toThrow('Not enough troops available');
  });

  test('returnReinforcements should remove animal reinforcements without creating a return event', async () => {
    using database = await prepareTestDatabase();

    const targetVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const sourceTileId = database.selectValue({
      sql: `
        SELECT id
        FROM tiles
        WHERE id != $target_tile_id
          AND id NOT IN (SELECT tile_id FROM villages)
        ORDER BY id
        LIMIT 1
      `,
      bind: { $target_tile_id: targetVillage.tile_id },
      schema: tileIdSchema,
    })!;

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES (
          $tile_id,
          $source_tile_id,
          (SELECT id FROM unit_ids WHERE unit = 'RAT'),
          $amount
        )
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
        $amount: 5,
      },
    });

    const returnEventCountBefore = database.selectValue({
      sql: `
        SELECT COUNT(*)
        FROM events
        WHERE type = 'troopMovementReturn'
      `,
      schema: z.number(),
    })!;

    returnReinforcements(
      database,
      createControllerArgs<'/tiles/:tileId/return-reinforcements', 'post'>({
        path: { tileId: targetVillage.tile_id },
        body: {
          sourceTileId,
          troops: [{ unitId: 'RAT', amount: 3 }],
        },
      }),
    );

    const remainingRatAmount = database.selectValue({
      sql: `
        SELECT t.amount
        FROM troops t
          JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE
          t.tile_id = $tile_id
          AND t.source_tile_id = $source_tile_id
          AND ui.unit = 'RAT'
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
      },
      schema: z.number().nullable(),
    });

    const returnEventCountAfter = database.selectValue({
      sql: `
        SELECT COUNT(*)
        FROM events
        WHERE type = 'troopMovementReturn'
      `,
      schema: z.number(),
    })!;

    expect(remainingRatAmount).toBe(2);
    expect(returnEventCountAfter).toBe(returnEventCountBefore);
  });

  test('returnReinforcements should only create return events for non-animal troops in mixed selections', async () => {
    using database = await prepareTestDatabase();

    const targetVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const sourceTileId = database.selectValue({
      sql: `
        SELECT id
        FROM tiles
        WHERE id != $target_tile_id
          AND id NOT IN (SELECT tile_id FROM villages)
        ORDER BY id
        LIMIT 1
      `,
      bind: { $target_tile_id: targetVillage.tile_id },
      schema: tileIdSchema,
    })!;

    const sourceVillageId = database.selectValue({
      sql: `
        INSERT INTO villages (name, slug, tile_id, player_id)
        VALUES ($name, $slug, $tile_id, $player_id)
        RETURNING id
      `,
      bind: {
        $name: 'Mixed Return Source Village',
        $slug: `mixed-return-source-${Date.now()}`,
        $tile_id: sourceTileId,
        $player_id: playerId,
      },
      schema: villageSchema.shape.id,
    })!;

    database.exec({
      sql: `
        INSERT INTO resource_sites (tile_id, wood, clay, iron, wheat, updated_at)
        VALUES ($tile_id, 750, 750, 750, 750, $updated_at)
        ON CONFLICT(tile_id) DO NOTHING
      `,
      bind: {
        $tile_id: sourceTileId,
        $updated_at: Date.now(),
      },
    });

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES
          (
            $tile_id,
            $source_tile_id,
            (SELECT id FROM unit_ids WHERE unit = 'RAT'),
            2
          ),
          (
            $tile_id,
            $source_tile_id,
            (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'),
            7
          )
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
      },
    });

    setTroopWheatProductionEffectValue(database, targetVillage.id, 10);
    setTroopWheatProductionEffectValue(database, sourceVillageId, 2);

    returnReinforcements(
      database,
      createControllerArgs<'/tiles/:tileId/return-reinforcements', 'post'>({
        path: { tileId: targetVillage.tile_id },
        body: {
          sourceTileId,
          troops: [
            { unitId: 'RAT', amount: 2 },
            { unitId: 'LEGIONNAIRE', amount: 3 },
          ],
        },
      }),
    );

    const remainingTroops = database.selectObjects({
      sql: `
        SELECT ui.unit AS unit_id, t.amount
        FROM troops t
          JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE
          t.tile_id = $tile_id
          AND t.source_tile_id = $source_tile_id
          AND ui.unit IN ('RAT', 'LEGIONNAIRE')
        ORDER BY ui.unit
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
      },
      schema: z.strictObject({
        unit_id: unitIdSchema,
        amount: z.number(),
      }),
    });

    const returnEvent = database.selectObject({
      sql: `
        SELECT
          JSON_ARRAY_LENGTH(meta, '$.troops') AS troop_count,
          JSON_EXTRACT(meta, '$.troops[0].unitId') AS unit_id,
          JSON_EXTRACT(meta, '$.troops[0].amount') AS amount
        FROM events
        WHERE type = 'troopMovementReturn'
        ORDER BY id DESC
        LIMIT 1
      `,
      schema: z.strictObject({
        troop_count: z.number(),
        unit_id: unitIdSchema,
        amount: z.number(),
      }),
    })!;

    expect(remainingTroops).toStrictEqual([
      { unit_id: 'LEGIONNAIRE', amount: 4 },
    ]);
    expect(returnEvent.troop_count).toBe(1);
    expect(returnEvent.unit_id).toBe('LEGIONNAIRE');
    expect(returnEvent.amount).toBe(3);
    expect(getTroopWheatProductionEffectValue(database, targetVillage.id)).toBe(
      7,
    );
    expect(getTroopWheatProductionEffectValue(database, sourceVillageId)).toBe(
      5,
    );
  });

  test('returnSentReinforcements should create a return event back to the current village', async () => {
    using database = await prepareTestDatabase();

    const sourceVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const stationedTileId = database.selectValue({
      sql: `
        SELECT id
        FROM tiles
        WHERE id != $source_tile_id
          AND id NOT IN (SELECT tile_id FROM villages)
        ORDER BY id
        LIMIT 1
      `,
      bind: { $source_tile_id: sourceVillage.tile_id },
      schema: tileIdSchema,
    })!;

    const stationedVillageId = database.selectValue({
      sql: `
        INSERT INTO villages (name, slug, tile_id, player_id)
        VALUES ($name, $slug, $tile_id, $player_id)
        RETURNING id
      `,
      bind: {
        $name: 'Remote Garrison',
        $slug: `remote-garrison-${Date.now()}`,
        $tile_id: stationedTileId,
        $player_id: playerId,
      },
      schema: villageSchema.shape.id,
    })!;

    database.exec({
      sql: `
        INSERT INTO resource_sites (tile_id, wood, clay, iron, wheat, updated_at)
        VALUES ($tile_id, 750, 750, 750, 750, $updated_at)
        ON CONFLICT(tile_id) DO NOTHING
      `,
      bind: {
        $tile_id: stationedTileId,
        $updated_at: Date.now(),
      },
    });

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES (
          $tile_id,
          $source_tile_id,
          (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'),
          $amount
        )
      `,
      bind: {
        $tile_id: stationedTileId,
        $source_tile_id: sourceVillage.tile_id,
        $amount: 7,
      },
    });

    setTroopWheatProductionEffectValue(database, sourceVillage.id, 3);
    setTroopWheatProductionEffectValue(database, stationedVillageId, 7);

    const sourceTroopWheatEffectBefore = getTroopWheatProductionEffectValue(
      database,
      sourceVillage.id,
    );

    const stationedTroopWheatEffectBefore = getTroopWheatProductionEffectValue(
      database,
      stationedVillageId,
    );

    returnSentReinforcements(
      database,
      createControllerArgs<'/tiles/:tileId/return-sent-reinforcements', 'post'>(
        {
          path: { tileId: sourceVillage.tile_id },
          body: {
            stationedTileId,
            troops: [{ unitId: 'LEGIONNAIRE', amount: 4 }],
          },
        },
      ),
    );

    const stationedAmount = database.selectValue({
      sql: `
        SELECT t.amount
        FROM troops t
          JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE
          t.tile_id = $tile_id
          AND t.source_tile_id = $source_tile_id
          AND ui.unit = 'LEGIONNAIRE'
      `,
      bind: {
        $tile_id: stationedTileId,
        $source_tile_id: sourceVillage.tile_id,
      },
      schema: z.number().nullable(),
    });

    const returnEvent = database.selectObject({
      sql: `
        SELECT
          type,
          JSON_EXTRACT(meta, '$.troops[0].unitId') AS unit_id,
          JSON_EXTRACT(meta, '$.troops[0].amount') AS amount,
          JSON_EXTRACT(meta, '$.originTileId') AS origin_tile_id,
          JSON_EXTRACT(meta, '$.targetTileId') AS target_tile_id,
          JSON_EXTRACT(meta, '$.originalMovementType') AS original_movement_type
        FROM events
        WHERE type = 'troopMovementReturn'
        ORDER BY id DESC
        LIMIT 1
      `,
      schema: z.strictObject({
        type: z.string(),
        unit_id: unitIdSchema,
        amount: z.number(),
        origin_tile_id: tileIdSchema,
        target_tile_id: tileIdSchema,
        original_movement_type: z.string(),
      }),
    })!;

    expect(stationedAmount).toBe(3);
    expect(
      getTroopWheatProductionEffectValue(database, stationedVillageId),
    ).toBe(stationedTroopWheatEffectBefore - 4);
    expect(getTroopWheatProductionEffectValue(database, sourceVillage.id)).toBe(
      sourceTroopWheatEffectBefore + 4,
    );
    expect(returnEvent.type).toBe('troopMovementReturn');
    expect(returnEvent.unit_id).toBe('LEGIONNAIRE');
    expect(returnEvent.amount).toBe(4);
    expect(returnEvent.origin_tile_id).toBe(stationedTileId);
    expect(returnEvent.target_tile_id).toBe(sourceVillage.tile_id);
    expect(returnEvent.original_movement_type).toBe(
      'troopMovementReturnReinforcements',
    );
  });

  test('returnSentReinforcements should not move wheat consumption when returning from an oasis', async () => {
    using database = await prepareTestDatabase();

    const sourceVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const stationedTileId = database.selectValue({
      sql: `
        SELECT tile_id
        FROM oasis
        WHERE tile_id != $source_tile_id
        ORDER BY tile_id
        LIMIT 1
      `,
      bind: { $source_tile_id: sourceVillage.tile_id },
      schema: z.number(),
    })!;

    database.exec({
      sql: `
        UPDATE oasis
        SET village_id = $village_id
        WHERE tile_id = $tile_id
      `,
      bind: {
        $tile_id: stationedTileId,
        $village_id: sourceVillage.id,
      },
    });

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES (
          $tile_id,
          $source_tile_id,
          (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'),
          $amount
        )
      `,
      bind: {
        $tile_id: stationedTileId,
        $source_tile_id: sourceVillage.tile_id,
        $amount: 7,
      },
    });

    setTroopWheatProductionEffectValue(database, sourceVillage.id, 3);

    returnSentReinforcements(
      database,
      createControllerArgs<'/tiles/:tileId/return-sent-reinforcements', 'post'>(
        {
          path: { tileId: sourceVillage.tile_id },
          body: {
            stationedTileId,
            troops: [{ unitId: 'LEGIONNAIRE', amount: 4 }],
          },
        },
      ),
    );

    const stationedAmount = database.selectValue({
      sql: `
        SELECT t.amount
        FROM troops t
          JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE
          t.tile_id = $tile_id
          AND t.source_tile_id = $source_tile_id
          AND ui.unit = 'LEGIONNAIRE'
      `,
      bind: {
        $tile_id: stationedTileId,
        $source_tile_id: sourceVillage.tile_id,
      },
      schema: z.number().nullable(),
    });

    expect(stationedAmount).toBe(3);
    expect(getTroopWheatProductionEffectValue(database, sourceVillage.id)).toBe(
      3,
    );
  });

  test('relocateSentReinforcements should create a reinforcement movement to the new target village', async () => {
    using database = await prepareTestDatabase();

    const sourceVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const stationedTileId = database.selectValue({
      sql: `
        SELECT id
        FROM tiles
        WHERE id != $source_tile_id
          AND id NOT IN (SELECT tile_id FROM villages)
        ORDER BY id
        LIMIT 1
      `,
      bind: { $source_tile_id: sourceVillage.tile_id },
      schema: tileIdSchema,
    })!;

    const targetTileId = database.selectValue({
      sql: `
        SELECT id
        FROM tiles
        WHERE id NOT IN ($source_tile_id, $stationed_tile_id)
          AND id NOT IN (SELECT tile_id FROM villages)
        ORDER BY id
        LIMIT 1
      `,
      bind: {
        $source_tile_id: sourceVillage.tile_id,
        $stationed_tile_id: stationedTileId,
      },
      schema: tileIdSchema,
    })!;

    database.exec({
      sql: `
        INSERT INTO villages (name, slug, tile_id, player_id)
        VALUES
          ($stationed_name, $stationed_slug, $stationed_tile_id, $player_id),
          ($target_name, $target_slug, $target_tile_id, $player_id)
      `,
      bind: {
        $stationed_name: 'Relocation Origin Village',
        $stationed_slug: `relocation-origin-${Date.now()}`,
        $stationed_tile_id: stationedTileId,
        $target_name: 'Relocation Destination Village',
        $target_slug: `relocation-destination-${Date.now()}`,
        $target_tile_id: targetTileId,
        $player_id: playerId,
      },
    });

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES (
          $tile_id,
          $source_tile_id,
          (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'),
          $amount
        )
      `,
      bind: {
        $tile_id: stationedTileId,
        $source_tile_id: sourceVillage.tile_id,
        $amount: 6,
      },
    });

    relocateSentReinforcements(
      database,
      createControllerArgs<
        '/tiles/:tileId/relocate-sent-reinforcements',
        'post'
      >({
        path: { tileId: sourceVillage.tile_id },
        body: {
          stationedTileId,
          troops: [{ unitId: 'LEGIONNAIRE', amount: 2 }],
        },
      }),
    );

    const stationedAmount = database.selectValue({
      sql: `
        SELECT t.amount
        FROM troops t
          JOIN unit_ids ui ON ui.id = t.unit_id
        WHERE
          t.tile_id = $tile_id
          AND t.source_tile_id = $source_tile_id
          AND ui.unit = 'LEGIONNAIRE'
      `,
      bind: {
        $tile_id: stationedTileId,
        $source_tile_id: sourceVillage.tile_id,
      },
      schema: z.number().nullable(),
    });

    const stationedVillageTroops = database.selectValue({
      sql: `
          SELECT t.amount
          FROM troops t
            JOIN unit_ids ui ON ui.id = t.unit_id
          WHERE
            t.tile_id = $tile_id
            AND t.source_tile_id = $source_tile_id
            AND ui.unit = 'LEGIONNAIRE'
        `,
      bind: {
        $tile_id: stationedTileId,
        $source_tile_id: stationedTileId,
      },
      schema: z.number().nullable(),
    })!;

    expect(stationedAmount).toBe(4);
    expect(stationedVillageTroops).toBe(2);
  });

  test('relocateSentReinforcements should reject relocation to an oasis', async () => {
    using database = await prepareTestDatabase();

    const sourceVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const stationedTileId = database.selectValue({
      sql: `
        SELECT tile_id
        FROM oasis
        LIMIT 1
      `,
      schema: z.number(),
    })!;

    database.exec({
      sql: `
        UPDATE oasis
        SET village_id = $village_id
        WHERE tile_id = $tile_id
      `,
      bind: {
        $tile_id: stationedTileId,
        $village_id: sourceVillage.id,
      },
    });

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES (
          $tile_id,
          $source_tile_id,
          (SELECT id FROM unit_ids WHERE unit = 'LEGIONNAIRE'),
          $amount
        )
      `,
      bind: {
        $tile_id: stationedTileId,
        $source_tile_id: sourceVillage.tile_id,
        $amount: 6,
      },
    });

    expect(() =>
      relocateSentReinforcements(
        database,
        createControllerArgs<
          '/tiles/:tileId/relocate-sent-reinforcements',
          'post'
        >({
          path: { tileId: sourceVillage.tile_id },
          body: {
            stationedTileId,
            troops: [{ unitId: 'LEGIONNAIRE', amount: 2 }],
          },
        }),
      ),
    ).toThrow('Relocations cannot be sent to oases');

    const sent = getSentReinforcementsByTile(
      database,
      createControllerArgs<'/tiles/:tileId/sent-reinforcements'>({
        path: { tileId: sourceVillage.tile_id },
      }),
    );

    expect(
      sent.find((entry) => entry.village.tileId === stationedTileId)
        ?.canRelocate,
    ).toBe(false);

    const stationed = getStationedTroopsByTile(
      database,
      createControllerArgs<'/tiles/:tileId/stationed-troops'>({
        path: { tileId: stationedTileId },
      }),
    );

    expect(
      stationed.find((troop) => troop.sourceTileId === sourceVillage.tile_id)
        ?.canRelocate,
    ).toBe(false);
  });

  test('relocateReinforcements should relocate hero and update hero effects village', async () => {
    using database = await prepareTestDatabase();

    const targetVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const sourceTileId = database.selectValue({
      sql: `
        SELECT id
        FROM tiles
        WHERE id != $target_tile_id
          AND id NOT IN (SELECT tile_id FROM villages)
        ORDER BY id
        LIMIT 1
      `,
      bind: { $target_tile_id: targetVillage.tile_id },
      schema: tileIdSchema,
    })!;

    const sourceVillageId = database.selectValue({
      sql: `
        INSERT INTO villages (name, slug, tile_id, player_id)
        VALUES ($name, $slug, $tile_id, $player_id)
        RETURNING id
      `,
      bind: {
        $name: 'Hero Relocation Source Village',
        $slug: `hero-relocation-source-${Date.now()}`,
        $tile_id: sourceTileId,
        $player_id: playerId,
      },
      schema: villageSchema.shape.id,
    })!;

    database.exec({
      sql: `
        INSERT INTO resource_sites (tile_id, wood, clay, iron, wheat, updated_at)
        VALUES
          ($target_tile_id, 750, 750, 750, 750, $updated_at),
          ($source_tile_id, 750, 750, 750, 750, $updated_at)
        ON CONFLICT(tile_id) DO NOTHING
      `,
      bind: {
        $target_tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
        $updated_at: Date.now(),
      },
    });

    const heroUnitId = database.selectValue({
      sql: "SELECT id FROM unit_ids WHERE unit = 'HERO'",
      schema: z.number(),
    })!;

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES ($tile_id, $source_tile_id, $unit_id, 2)
      `,
      bind: {
        $tile_id: targetVillage.tile_id,
        $source_tile_id: sourceTileId,
        $unit_id: heroUnitId,
      },
    });

    database.exec({
      sql: `
        UPDATE heroes
        SET village_id = $village_id
        WHERE player_id = $player_id
      `,
      bind: {
        $village_id: sourceVillageId,
        $player_id: playerId,
      },
    });

    const wheatEffectId = database.selectValue({
      sql: selectWheatProductionEffectIdQuery,
      schema: z.number(),
    })!;

    database.exec({
      sql: insertEffectQuery,
      bind: {
        $effect_id: wheatEffectId,
        $value: 1,
        $type: 'base',
        $scope: 'village',
        $source: 'hero',
        $tile_id: sourceTileId,
        $source_specifier: 0,
      },
    });

    database.exec({
      sql: `
        UPDATE effects
        SET tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
        WHERE
          source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero')
          AND scope_id = (SELECT id FROM effect_scope_ids WHERE scope = 'village')
      `,
      bind: {
        $village_id: sourceVillageId,
      },
    });

    relocateReinforcements(
      database,
      createControllerArgs<'/tiles/:tileId/relocate-reinforcements', 'post'>({
        path: { tileId: targetVillage.tile_id },
        body: {
          sourceTileId,
          troops: [{ unitId: 'HERO', amount: 1 }],
        },
      }),
    );

    const heroVillageId = database.selectValue({
      sql: 'SELECT village_id FROM heroes WHERE player_id = $player_id',
      bind: { $player_id: playerId },
      schema: z.number(),
    });

    const heroEffectTileIds = database.selectValues({
      sql: `
        SELECT tile_id
        FROM effects
        WHERE
          source_id = (SELECT id FROM effect_source_ids WHERE source = 'hero')
          AND scope_id = (SELECT id FROM effect_scope_ids WHERE scope = 'village')
      `,
      schema: z.number(),
    });

    expect(heroVillageId).toBe(targetVillage.id);
    expect(heroEffectTileIds.length).toBeGreaterThan(0);
    expect(heroEffectTileIds.every((id) => id === targetVillage.tile_id)).toBe(
      true,
    );
  });

  test('relocateSentReinforcements should relocate hero to the stationed village', async () => {
    using database = await prepareTestDatabase();

    const sourceVillage = database.selectObject({
      sql: `
        SELECT id, tile_id
        FROM villages
        WHERE player_id = $player_id
        ORDER BY id
        LIMIT 1
      `,
      bind: { $player_id: playerId },
      schema: z.strictObject({
        id: villageSchema.shape.id,
        tile_id: villageSchema.shape.tileId,
      }),
    })!;

    const stationedTileId = database.selectValue({
      sql: `
        SELECT id
        FROM tiles
        WHERE id != $source_tile_id
          AND id NOT IN (SELECT tile_id FROM villages)
        ORDER BY id
        LIMIT 1
      `,
      bind: { $source_tile_id: sourceVillage.tile_id },
      schema: tileIdSchema,
    })!;

    const stationedVillageId = database.selectValue({
      sql: `
        INSERT INTO villages (name, slug, tile_id, player_id)
        VALUES ($name, $slug, $tile_id, $player_id)
        RETURNING id
      `,
      bind: {
        $name: 'Hero Stationed Village',
        $slug: `hero-stationed-${Date.now()}`,
        $tile_id: stationedTileId,
        $player_id: playerId,
      },
      schema: villageSchema.shape.id,
    })!;

    database.exec({
      sql: `
        INSERT INTO resource_sites (tile_id, wood, clay, iron, wheat, updated_at)
        VALUES ($tile_id, 750, 750, 750, 750, $updated_at)
        ON CONFLICT(tile_id) DO NOTHING
      `,
      bind: {
        $tile_id: stationedTileId,
        $updated_at: Date.now(),
      },
    });

    const heroUnitId = database.selectValue({
      sql: "SELECT id FROM unit_ids WHERE unit = 'HERO'",
      schema: z.number(),
    })!;

    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        VALUES ($tile_id, $source_tile_id, $unit_id, 1)
      `,
      bind: {
        $tile_id: stationedTileId,
        $source_tile_id: sourceVillage.tile_id,
        $unit_id: heroUnitId,
      },
    });

    database.exec({
      sql: `
        UPDATE heroes
        SET village_id = $village_id
        WHERE player_id = $player_id
      `,
      bind: {
        $village_id: sourceVillage.id,
        $player_id: playerId,
      },
    });

    relocateSentReinforcements(
      database,
      createControllerArgs<
        '/tiles/:tileId/relocate-sent-reinforcements',
        'post'
      >({
        path: { tileId: sourceVillage.tile_id },
        body: {
          stationedTileId,
          troops: [{ unitId: 'HERO', amount: 1 }],
        },
      }),
    );

    const heroVillageId = database.selectValue({
      sql: 'SELECT village_id FROM heroes WHERE player_id = $player_id',
      bind: { $player_id: playerId },
      schema: z.number(),
    });

    expect(heroVillageId).toBe(stationedVillageId);
  });

  test('getPlayerBySlug should return player details by slug', async () => {
    using database = await prepareTestDatabase();

    const player = database.selectValue({
      sql: 'SELECT slug FROM players WHERE id = $player_id',
      bind: { $player_id: playerId },
      schema: z.string(),
    })!;

    const result = getPlayerBySlug(
      database,
      createControllerArgs<'/players/:playerSlug'>({
        path: { playerSlug: player },
      }),
    )!;

    expect(result).toBeDefined();
    expect(result.slug).toBe(player);
    expect(result).toHaveProperty('id');
    expect(result).toHaveProperty('name');
  });

  test('getPlayerBySlug should return null if player does not exist', async () => {
    using database = await prepareTestDatabase();

    const result = getPlayerBySlug(
      database,
      createControllerArgs<'/players/:playerSlug'>({
        path: { playerSlug: 'missing-player' },
      }),
    );

    expect(result).toBeNull();
  });
});
