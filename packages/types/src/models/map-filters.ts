import { z } from 'zod';

export const mapFiltersSchema = z.strictObject({
  shouldShowFactionReputation: z.boolean(),
  shouldShowOasisIcons: z.boolean(),
  shouldShowTileTooltips: z.boolean(),
  shouldShowTroopMovements: z.boolean(),
  shouldShowWheatFields: z.boolean(),
});

export type MapFilters = z.infer<typeof mapFiltersSchema>;
