import { useSuspenseQuery } from '@tanstack/react-query';
import { use } from 'react';
import { effectsCacheKey } from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api/api-context';

export const useEffects = (tileId: number) => {
  const { apiClient } = use(ApiContext);

  const { data: effects } = useSuspenseQuery({
    queryKey: [effectsCacheKey, tileId],
    queryFn: async () => {
      const { data } = await apiClient.get('/tiles/:tileId/effects', {
        path: {
          tileId,
        },
      });

      return data;
    },
  });

  return {
    effects,
  };
};
