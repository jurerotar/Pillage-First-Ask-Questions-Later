import type { Village } from '@pillage-first/types/models/village';
import { findVillageBuilding } from 'app/(game)/(...village-slug)/utils/village-buildings';

export type VillageOption = Pick<
  Village,
  'id' | 'tileId' | 'coordinates' | 'name'
>;

export const getMarketplaceLevel = (
  village: Pick<Village, 'buildingFields'>,
) => {
  return findVillageBuilding(village.buildingFields, 'MARKETPLACE')?.level ?? 0;
};
