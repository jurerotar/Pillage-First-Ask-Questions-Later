import { useSuspenseQuery } from '@tanstack/react-query';
import { use } from 'react';
import { farmListTargetsCacheKey } from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api-context';

export const useFarmListTargets = (farmListId: number) => {
  const { apiClient } = use(ApiContext);

  const { data: targets } = useSuspenseQuery({
    queryKey: [farmListTargetsCacheKey, farmListId],
    queryFn: async () => {
      const { data } = await apiClient.get('/farm-lists/:farmListId', {
        path: {
          farmListId,
        },
      });

      return data.targets;
    },
  });

  return { targets };
};
