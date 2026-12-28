import { getServer } from '../../../cache/server-cache';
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
        const { speed } = getServer(database).configuration;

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

      const troops = getOasisRepopulationTroops(
        getServer(database).seed,
        oasisTileId,
        population,
      );

      addTroops(database, oasisTileId, oasisTileId, troops);

      return { affectedVillageIds: [], affectedTileIds: [oasisTileId] };
    },
  );
