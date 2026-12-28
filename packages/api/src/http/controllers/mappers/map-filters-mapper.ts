import type { z } from 'zod';
import type { MapFilters } from '@pillage-first/types/models/map-filters';
import type { getMapFiltersRowSchema } from '../schemas/map-filters-schemas';

export const mapMapFiltersRowToDto = (
  row: z.infer<typeof getMapFiltersRowSchema>,
): MapFilters => ({
  shouldShowFactionReputation: Boolean(row.should_show_faction_reputation),
  shouldShowOasisIcons: Boolean(row.should_show_oasis_icons),
  shouldShowTileTooltips: Boolean(row.should_show_tile_tooltips),
  shouldShowTroopMovements: Boolean(row.should_show_troop_movements),
  shouldShowWheatFields: Boolean(row.should_show_wheat_fields),
});
