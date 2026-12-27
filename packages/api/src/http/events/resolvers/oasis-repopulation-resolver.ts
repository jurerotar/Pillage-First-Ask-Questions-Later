import { speedSchema } from '@pillage-first/types/models/server';
import { selectOasisRepopulationContextQuery } from '../../../queries/oasis-queries';
import { getOasisRepopulationTroops } from '../../../utils/oasis-animals';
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
        sql: selectOasisRepopulationContextQuery,
        bind: { $tile: oasisTileId },
        schema: oasisPopulationRowSchema,
      });

      if (!population) {
        return { affectedVillageIds: [], affectedTileIds: [] };
      }

      const troops = getOasisRepopulationTroops(oasisTileId, population);

      addTroops(database, oasisTileId, oasisTileId, troops);

      return { affectedVillageIds: [], affectedTileIds: [oasisTileId] };
    },
  );
