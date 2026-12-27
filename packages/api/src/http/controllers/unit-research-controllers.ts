import { z } from 'zod';
import { researchedUnitDtoSchema } from '@pillage-first/types/dtos/unit';
import { selectVillageResearchedUnitsQuery } from '../../queries/unit-queries';
import { createController } from '../controller';

export const getResearchedUnits = createController(
  '/villages/:villageId/researched-units',
  {
    summary: 'Get researched units in village',
    requestParams: {
      path: z.strictObject({
        villageId: z.coerce.number(),
      }),
    },
    response: z.array(researchedUnitDtoSchema),
  },
)(({ database, path: { villageId } }) => {
  const unitIds = database.selectValues({
    sql: selectVillageResearchedUnitsQuery,
    bind: { $village_id: villageId },
    schema: researchedUnitDtoSchema.shape.unitId,
  });

  return unitIds.map((unitId) => ({ unitId }));
});
