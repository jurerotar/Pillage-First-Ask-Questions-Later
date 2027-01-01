import { useSuspenseQuery } from '@tanstack/react-query';
import { useVillageStorageOptions } from 'app/(game)/(...village-slug)/hooks/use-village-storage-options';

export const useVillageStorage = () => {
  const { data: storage } = useSuspenseQuery(useVillageStorageOptions());

  return { storage };
};
