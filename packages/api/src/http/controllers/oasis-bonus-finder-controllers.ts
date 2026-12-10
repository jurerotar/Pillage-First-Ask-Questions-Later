import { z } from 'zod';
import { oasisByBonusSearchResultItemDtoSchema } from '@pillage-first/types/dtos/oasis-search';
import { resourceFieldCompositionSchema } from '@pillage-first/types/models/resource-field-composition';
import { getTilesWithBonuses as getTilesWithBonusesResult } from '../../utils/oasis-bonus-finder';
import { numberSchema } from '../../utils/zod/primitive-schemas';
import { createController } from '../controller';
import { oasisBonusSlotSchema } from './schemas/oasis-bonus-finder-schemas';

export const getTilesWithBonuses = createController(
  '/search/oases/by-bonus',
  'query',
  {
    summary: 'Find tiles with specific oasis bonuses',
    requestBody: z.strictObject({
      x: numberSchema,
      y: numberSchema,
      resourceFieldComposition: resourceFieldCompositionSchema.or(
        z.literal('any-cropper'),
      ),
      bonuses: z.strictObject({
        firstOasis: oasisBonusSlotSchema,
        secondOasis: oasisBonusSlotSchema,
        thirdOasis: oasisBonusSlotSchema,
      }),
      showOccupiedTiles: z.boolean(),
      onlyUseUnoccupiedOases: z.boolean(),
    }),
    response: z.array(oasisByBonusSearchResultItemDtoSchema),
  },
)(({ database, body }) => {
  return getTilesWithBonusesResult(database, body);
});
