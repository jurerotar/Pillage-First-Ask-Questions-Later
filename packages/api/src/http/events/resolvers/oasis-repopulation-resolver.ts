import { speedSchema } from '@pillage-first/types/models/server';
import { getOasisBaselineTroops } from '../../../utils/oasis-animals';
import { addTroops } from '../../../utils/troops';
import { oasisPopulationRowSchema } from '../../controllers/schemas/oasis-schemas';
import { defineEventResolver } from '../resolver';

export const oasisRepopulationResolver =
  defineEventResolver<'oasisRepopulation'>(
    (database) => ({
      validate: () => [],
      duration: () => {
        const speed = database.selectValue({
          sql: 'SELECT speed FROM servers',
          schema: speedSchema,
        })!;

        return (12 * 60 * 60 * 1000) / speed;
      },
    }),
    (database, { oasisTileId }) => {
      const population = database.selectObject({
        sql: `
          SELECT
            s.seed,
            COALESCE(c.clear_count, 0) AS clearCount,
            COALESCE(MAX(CASE WHEN r.resource <> 'wheat' THEN r.resource END), 'wheat') AS resource
          FROM oasis o
          JOIN resource_ids r ON r.id = o.resource_id
          CROSS JOIN servers s
          LEFT JOIN oasis_clear_counts c ON c.tile_id = o.tile_id
          WHERE o.tile_id = $tile
            AND o.bonus > 0
            AND NOT EXISTS (SELECT 1 FROM troops WHERE tile_id = $tile AND source_tile_id = $tile)
          GROUP BY o.tile_id
          HAVING MAX(o.village_id) IS NULL
        `,
        bind: { $tile: oasisTileId },
        schema: oasisPopulationRowSchema,
      });

      if (!population) {
        return { affectedVillageIds: [], affectedTileIds: [] };
      }

      const { seed, resource, clearCount } = population;
      const baseline = getOasisBaselineTroops(seed, oasisTileId, resource);

      addTroops(
        database,
        baseline.map(({ unitId, amount: baselineAmount }) => ({
          unitId,
          tileId: oasisTileId,
          sourceTileId: oasisTileId,
          amount: Math.round(baselineAmount * (1 + 0.1 * clearCount ** 0.8)),
        })),
      );

      return { affectedVillageIds: [], affectedTileIds: [oasisTileId] };
    },
  );
