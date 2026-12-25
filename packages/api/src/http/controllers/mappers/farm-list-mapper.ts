import type { z } from 'zod';
import type { farmListTargetDtoSchema } from '@pillage-first/types/dtos/farm-list';
import type { farmListTargetRowSchema } from '../schemas/farm-list-schemas';

export const mapFarmListTarget = (
  row: z.infer<typeof farmListTargetRowSchema>,
): z.infer<typeof farmListTargetDtoSchema> => {
  return {
    tileId: row.tile_id,
    type: row.type,
    coordinates: { x: row.coordinates_x, y: row.coordinates_y },
    villageName: row.village_name,
    resource: row.resource,
    bonusType: row.bonus_type,
    troops: row.troops,
  };
};
