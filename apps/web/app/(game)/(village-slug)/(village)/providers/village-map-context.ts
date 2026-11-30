import { createContext } from 'react';
import type { Preferences } from '@pillage-first/types/models/preferences';

type VillageMapContextValue = {
  bookmarks: Record<string, string>;
  isWiderThanLg: boolean;
  shouldShowBuildingNames: Preferences['shouldShowBuildingNames'];
};

export const VillageMapContext = createContext<VillageMapContextValue>(
  {} as VillageMapContextValue,
);
