import { z } from 'zod';
import { oasisByBonusSearchResultItemDtoSchema } from '@pillage-first/types/dtos/oasis-search';
import { getTilesWithBonuses as getTilesWithBonusesResult } from '../../utils/oasis-bonus-finder';
import { createController } from '../controller';
import { oasisBonusSearchSchema } from './schemas/oasis-bonus-finder-schemas';

export const getTilesWithBonuses = createController(
  '/search/oases/by-bonus',
  'query',
  {
    summary: 'Find tiles with specific oasis bonuses',
    requestBody: oasisBonusSearchSchema,
    response: z.array(oasisByBonusSearchResultItemDtoSchema),
  },
)(({ database, body }) => {
  return getTilesWithBonusesResult(database, body);
});
