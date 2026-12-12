import { units } from '@pillage-first/game-assets/units';
import { getUnitWheatUpkeep } from '@pillage-first/game-assets/utils/units';
import type { Unit } from '@pillage-first/types/models/unit';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { batchInsert } from '../utils/batch-insert';

export const unitDataSeeder = (database: DbFacade): void => {
  const unitDataToInsert: [Unit['id'], number][] = [];

  for (const unit of units) {
    unitDataToInsert.push([unit.id, getUnitWheatUpkeep(unit)]);
  }

  batchInsert(
    database,
    'unit_data',
    ['unit_id', 'wheat_consumption'],
    unitDataToInsert,
  );
};
