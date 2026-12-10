import { z } from 'zod';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

export const getMapFiltersRowSchema = z.strictObject({
  should_show_faction_reputation: numberSchema,
  should_show_oasis_icons: numberSchema,
  should_show_troop_movements: numberSchema,
  should_show_wheat_fields: numberSchema,
  should_show_tile_tooltips: numberSchema,
});
