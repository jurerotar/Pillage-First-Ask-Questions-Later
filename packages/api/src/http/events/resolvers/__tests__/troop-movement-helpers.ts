import { z } from 'zod';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { selectWheatProductionEffectIdQuery } from '../../../../queries/effect-queries';

// TODO: Review these helpers
export const getTroopWheatProductionEffectValue = (
  database: DbFacade,
  villageId: number,
) => {
  return database.selectValue({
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
};

export const setTroopWheatProductionEffectValue = (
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
      UPDATE effects
      SET value = $value
      WHERE
        tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
        AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
        AND effect_id = $effect_id;
    `,
    bind: {
      $effect_id: wheatEffectId,
      $village_id: villageId,
      $value: value,
    },
  });
};

export const getTileIdByCoordinates = (
  database: DbFacade,
  coordinates: { x: number; y: number },
) => {
  return database.selectValue({
    sql: 'SELECT id FROM tiles WHERE x = $x AND y = $y;',
    bind: { $x: coordinates.x, $y: coordinates.y },
    schema: tileIdSchema,
  })!;
};
