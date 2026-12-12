import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { calculateTotalPopulationForLevel } from '@pillage-first/game-assets/utils/buildings';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import { buildingIdSchema } from '@pillage-first/types/models/building';
import { resourceSchema } from '@pillage-first/types/models/resource';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import { prepareTestDatabase } from '../../testing';

describe('effectsSeeder', () => {
  test('effects seeded (>0) and reference valid effect_ids', async () => {
    using database = await prepareTestDatabase();

    const effectsCount = database.selectValue({
      sql: 'SELECT COUNT(*) FROM effects;',
      schema: z.number(),
    });

    expect(effectsCount).toBeGreaterThan(0);

    const invalid = database.selectValue({
      sql: `
        SELECT COUNT(*)
        FROM
          effects e
            LEFT JOIN effect_ids ei ON ei.id = e.effect_id
        WHERE
          ei.id IS NULL;
      `,
      schema: z.number(),
    });

    expect(invalid).toBe(0);
  });

  test('has building-based wheatProduction matching population (source_specifier = 0)', async () => {
    using database = await prepareTestDatabase();

    const wheatEffectId = database.selectValue({
      sql: "SELECT id FROM effect_ids WHERE effect = 'wheatProduction';",
      schema: z.number(),
    })!;

    const buildingFields = database.selectValue({
      sql: `
        SELECT json_group_array(json_object(
          'tile_id', v.tile_id,
          'building_id', bi.building,
          'level', bf.level
        ))
        FROM
          building_fields bf
            JOIN villages v ON v.id = bf.village_id
            JOIN building_ids bi ON bi.id = bf.building_id;
      `,
      schema: z
        .string()
        .transform((value): unknown => JSON.parse(value))
        .pipe(
          z.array(
            z.strictObject({
              tile_id: tileIdSchema,
              building_id: buildingIdSchema,
              level: z.number(),
            }),
          ),
        ),
    })!;

    const tilePopulations = new Map<number, number>();

    for (const { tile_id, building_id, level } of buildingFields) {
      const pop = calculateTotalPopulationForLevel(building_id, level);

      tilePopulations.set(tile_id, (tilePopulations.get(tile_id) ?? 0) + pop);
    }

    const effects = database.selectObjects({
      sql: `
        SELECT tile_id, value
        FROM
          effects
        WHERE
          effect_id = $effect_id
          AND type_id = (SELECT id FROM effect_type_ids WHERE type = 'base')
          AND scope_id = (SELECT id FROM effect_scope_ids WHERE scope = 'village')
          AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'building')
          AND source_specifier = 0;
      `,
      bind: { $effect_id: wheatEffectId },
      schema: z.strictObject({
        tile_id: tileIdSchema,
        value: z.number(),
      }),
    });

    const effectValues = new Map(effects.map((e) => [e.tile_id, e.value]));

    for (const [tileId, population] of tilePopulations) {
      expect(effectValues.get(tileId)).toBe(-population);
    }
  });

  test('has troops-based wheatProduction matching troop wheat consumption (source_specifier IS NULL)', async () => {
    using database = await prepareTestDatabase();

    const wheatEffectId = database.selectValue({
      sql: "SELECT id FROM effect_ids WHERE effect = 'wheatProduction';",
      schema: z.number(),
    })!;

    const troopRows = database.selectValue({
      sql: `
        SELECT json_group_array(json_object(
          'tile_id', tile_id,
          'unit_id', unit_id,
          'amount', amount
        ))
        FROM (
          SELECT v.tile_id, ui.unit AS unit_id, SUM(tr.amount) AS amount
          FROM troops AS tr
            JOIN unit_ids ui ON ui.id = tr.unit_id
            JOIN villages AS v ON tr.tile_id = v.tile_id
          GROUP BY v.tile_id, tr.unit_id
        );
      `,
      schema: z
        .string()
        .transform((value): unknown => JSON.parse(value))
        .pipe(
          z.array(
            z.strictObject({
              tile_id: tileIdSchema,
              unit_id: unitIdSchema,
              amount: z.number(),
            }),
          ),
        ),
    })!;

    const tileTroopConsumption = new Map<number, number>();

    for (const { tile_id, unit_id, amount } of troopRows) {
      const { tribe, unitWheatConsumption } = getUnitDefinition(unit_id);
      const upkeep = tribe === 'nature' ? 0 : unitWheatConsumption;

      tileTroopConsumption.set(
        tile_id,
        (tileTroopConsumption.get(tile_id) ?? 0) + upkeep * amount,
      );
    }

    const effects = database.selectObjects({
      sql: `
        SELECT tile_id, value
        FROM
          effects
        WHERE
          effect_id = $effect_id
          AND type_id = (SELECT id FROM effect_type_ids WHERE type = 'base')
          AND scope_id = (SELECT id FROM effect_scope_ids WHERE scope = 'village')
          AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
          AND source_specifier IS NULL;
      `,
      bind: { $effect_id: wheatEffectId },
      schema: z.strictObject({
        tile_id: tileIdSchema,
        value: z.number(),
      }),
    });

    const effectValues = new Map(effects.map((e) => [e.tile_id, e.value]));

    for (const [tileId, consumption] of tileTroopConsumption) {
      expect(effectValues.get(tileId)).toBe(consumption);
    }
  });

  test('seeds base resource effects on every oasis tile', async () => {
    using database = await prepareTestDatabase();

    const oasisTileCount = database.selectValue({
      sql: 'SELECT COUNT(DISTINCT tile_id) FROM oasis;',
      schema: z.number(),
    })!;

    const oasisBaseEffects = database.selectValue({
      sql: "SELECT COUNT(*) FROM effects WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'oasis') AND type_id = (SELECT id FROM effect_type_ids WHERE type = 'base');",
      schema: z.number(),
    });

    expect(oasisBaseEffects).toBe(oasisTileCount * 6);
  });

  test('seeds production bonuses for the villages that own NPC oases', async () => {
    using database = await prepareTestDatabase();

    const occupiedOases = database.selectObjects({
      sql: `
        SELECT v.tile_id, o.tile_id AS oasis_tile_id, ri.resource, o.bonus,
          COALESCE((
            SELECT MAX(bf.level)
            FROM building_fields bf
              JOIN building_ids bi ON bi.id = bf.building_id
            WHERE bf.village_id = v.id AND bi.building = 'WATERWORKS'
          ), 0) AS waterworks_level
        FROM oasis o
          JOIN villages v ON v.id = o.village_id
          JOIN resource_ids ri ON ri.id = o.resource_id
        WHERE v.player_id <> $player_id
        ORDER BY v.tile_id, o.tile_id, ri.resource;
      `,
      bind: { $player_id: PLAYER_ID },
      schema: z.strictObject({
        tile_id: villageSchema.shape.tileId,
        oasis_tile_id: tileIdSchema,
        resource: resourceSchema,
        bonus: z.number(),
        waterworks_level: z.number(),
      }),
    });

    const effects = database.selectObjects({
      sql: `
        SELECT e.tile_id, e.source_specifier AS oasis_tile_id, ei.effect, e.value, es.scope
        FROM effects e
          JOIN effect_ids ei ON ei.id = e.effect_id
          JOIN effect_scope_ids es ON es.id = e.scope_id
          JOIN effect_type_ids et ON et.id = e.type_id
          JOIN effect_source_ids eso ON eso.id = e.source_id
        WHERE et.type = 'bonus' AND eso.source = 'oasis'
        ORDER BY e.tile_id, e.source_specifier, ei.effect;
      `,
      schema: z.strictObject({
        tile_id: tileIdSchema,
        oasis_tile_id: tileIdSchema,
        effect: z.string(),
        value: z.number(),
        scope: z.string(),
      }),
    });

    expect(occupiedOases.length).toBeGreaterThan(0);
    expect(effects).toEqual(
      occupiedOases.map(
        ({ tile_id, oasis_tile_id, resource, bonus, waterworks_level }) => ({
          tile_id,
          oasis_tile_id,
          effect: `${resource}Production`,
          value: 1 + (bonus / 100) * (1 + 0.05 * waterworks_level),
          scope: 'village',
        }),
      ),
    );
  });

  test('oasis base production effects match oasis type', async () => {
    using database = await prepareTestDatabase();

    const oasisBonuses = database.selectObjects({
      sql: `
        SELECT o.tile_id, ri.resource, o.bonus
        FROM
          oasis o
            JOIN resource_ids ri ON ri.id = o.resource_id;
      `,
      schema: z.strictObject({
        tile_id: tileIdSchema,
        resource: resourceSchema,
        bonus: z.number(),
      }),
    });

    const oasisEffects = database.selectObjects({
      sql: `
        SELECT
          e.source_specifier AS tile_id,
          ei.effect,
          e.value
        FROM
          effects e
            JOIN effect_ids ei ON ei.id = e.effect_id
        WHERE
          e.type_id = (SELECT id FROM effect_type_ids WHERE type = 'base')
          AND e.scope_id = (SELECT id FROM effect_scope_ids WHERE scope = 'village')
          AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'oasis')
          AND ei.effect IN ('woodProduction', 'clayProduction', 'ironProduction', 'wheatProduction')
          AND e.tile_id = e.source_specifier;
      `,
      schema: z.strictObject({
        tile_id: tileIdSchema,
        effect: z.enum([
          'woodProduction',
          'clayProduction',
          'ironProduction',
          'wheatProduction',
        ]),
        value: z.number(),
      }),
    });

    const bonusesByTile = new Map<number, Map<string, number>>();

    for (const { tile_id, resource, bonus } of oasisBonuses) {
      const bonuses = bonusesByTile.get(tile_id) ?? new Map<string, number>();

      bonuses.set(resource, bonus);
      bonusesByTile.set(tile_id, bonuses);
    }

    const effectsByTileAndEffect = new Map<string, number>();

    for (const { tile_id, effect, value } of oasisEffects) {
      effectsByTileAndEffect.set(`${tile_id}-${effect}`, value);
    }

    const resources = ['wood', 'clay', 'iron', 'wheat'] as const;

    for (const [tileId, bonuses] of bonusesByTile) {
      for (const resource of resources) {
        const bonus = bonuses.get(resource);
        const expectedValue = bonus === 50 ? 80 : bonus === 25 ? 40 : 10;
        const actualValue = effectsByTileAndEffect.get(
          `${tileId}-${resource}Production`,
        );

        expect(actualValue).toBe(expectedValue);
      }
    }
  });

  test('oasis storage effects match oasis resource limits', async () => {
    using database = await prepareTestDatabase();

    const oasisLimits = database.selectObjects({
      sql: `
        SELECT
          tile_id,
          CASE
            WHEN MAX(bonus) = 50 OR COUNT(*) = 2 THEN 2000
            ELSE 1000
            END AS capacity
        FROM oasis
        GROUP BY tile_id;
      `,
      schema: z.strictObject({
        tile_id: tileIdSchema,
        capacity: z.number(),
      }),
    });

    const oasisStorageEffects = database.selectObjects({
      sql: `
        SELECT
          e.source_specifier AS tile_id,
          ei.effect,
          e.value
        FROM
          effects e
            JOIN effect_ids ei ON ei.id = e.effect_id
        WHERE
          e.type_id = (SELECT id FROM effect_type_ids WHERE type = 'base')
          AND e.scope_id = (SELECT id FROM effect_scope_ids WHERE scope = 'village')
          AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'oasis')
          AND ei.effect IN ('warehouseCapacity', 'granaryCapacity')
          AND e.tile_id = e.source_specifier;
      `,
      schema: z.strictObject({
        tile_id: tileIdSchema,
        effect: z.enum(['warehouseCapacity', 'granaryCapacity']),
        value: z.number(),
      }),
    });

    const effectsByTileAndEffect = new Map<string, number>();

    for (const { tile_id, effect, value } of oasisStorageEffects) {
      effectsByTileAndEffect.set(`${tile_id}-${effect}`, value);
    }

    for (const { tile_id, capacity } of oasisLimits) {
      expect(effectsByTileAndEffect.get(`${tile_id}-warehouseCapacity`)).toBe(
        capacity,
      );
      expect(effectsByTileAndEffect.get(`${tile_id}-granaryCapacity`)).toBe(
        capacity,
      );
    }
  });

  test('all effects have a non-zero value', async () => {
    using database = await prepareTestDatabase();

    const zeroEffects = database.selectValue({
      sql: 'SELECT COUNT(*) FROM effects WHERE value = 0 AND source_id != 1;',
      schema: z.number(),
    });

    expect(zeroEffects).toBe(0);
  });
});
