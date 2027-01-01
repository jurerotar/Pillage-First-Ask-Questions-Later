import { useSuspenseQuery } from '@tanstack/react-query';
import { use } from 'react';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { troopMovementsCacheKey } from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api/api-context';

export const useVillageTroopMovementStats = () => {
  const { apiClient } = use(ApiContext);
  const { currentVillage } = useCurrentVillage();

  const { data: stats } = useSuspenseQuery({
    queryKey: [troopMovementsCacheKey, currentVillage.tileId, 'stats'],
    queryFn: async () => {
      const { data } = await apiClient.get(
        '/tiles/:tileId/troop-movements/stats',
        {
          path: {
            tileId: currentVillage.tileId,
          },
        },
      );

      return data;
    },
    select: (stats) => new Map(stats.map((stat) => [stat.type, stat])),
  });

  return stats;
};
