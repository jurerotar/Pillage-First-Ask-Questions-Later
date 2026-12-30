import { z } from 'zod';
import { mapTileWorldItemDtoSchema } from '@pillage-first/types/dtos/map';
import { selectArtifactsAroundVillageQuery } from '../../queries/world-items-queries';
import { createController } from '../controller';
import { mapArtifactRowToDto } from './mappers/world-items-mapper';
import { getArtifactsAroundVillageRowSchema } from './schemas/world-items-schemas';

export const getArtifactsAroundVillage = createController(
  '/villages/:villageId/artifacts',
  {
    summary: 'Get artifacts around village',
    requestParams: {
      path: z.strictObject({
        villageId: z.coerce.number(),
      }),
    },
    response: z.array(mapTileWorldItemDtoSchema),
  },
)(({ database, path: { villageId } }) => {
  const rows = database.selectObjects({
    sql: selectArtifactsAroundVillageQuery,
    bind: { $village_id: villageId },
    schema: getArtifactsAroundVillageRowSchema,
  });

  return rows.map(mapArtifactRowToDto);
});
