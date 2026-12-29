import { useSuspenseQuery } from '@tanstack/react-query';
import { use } from 'react';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { collectableQuestCountCacheKey } from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api/api-context';

export const useCollectableQuestCount = () => {
  const { apiClient } = use(ApiContext);
  const { currentVillage } = useCurrentVillage();

  const { data: collectableQuestCount } = useSuspenseQuery({
    queryKey: [collectableQuestCountCacheKey, currentVillage.id],
    queryFn: async () => {
      const { data } = await apiClient.get('/me/quests/collectable-count', {
        query: {
          villageId: currentVillage.id,
        },
      });

      return data.collectableQuestCount;
    },
  });

  return {
    collectableQuestCount,
  };
};
