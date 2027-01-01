import { replaceEqualDeep, useQuery } from '@tanstack/react-query';
import { use, useMemo, useSyncExternalStore } from 'react';
import { currentVillageCacheKey } from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api/api-context';
import { getCurrentTime, subscribeToTimer } from 'app/(game)/utils/timer';
import { getTargetRoom, type TargetRoom } from '../utils/target-room';

const subscribeToNothing = () => () => {};

export const useTargetVillageRoom = (
  target: { id: number; slug: string } | undefined,
  duration: number,
) => {
  const { apiClient } = use(ApiContext);

  const { data } = useQuery({
    queryKey: [currentVillageCacheKey, target?.slug, 'storage', 'marketplace'],
    enabled: !!target,
    queryFn: async () => {
      const { data } = await apiClient.get('/villages/:villageId/storage', {
        path: { villageId: target!.id },
      });

      return data.projection;
    },
    staleTime: 0,
  });

  const getSnapshot = useMemo(() => {
    if (!data) {
      return () => null;
    }

    let lastTick: number | undefined;
    let snapshot: TargetRoom | undefined;

    return () => {
      const now = getCurrentTime();

      if (snapshot && lastTick === now) {
        return snapshot;
      }

      // Keep the snapshot identity stable until the forecast changes.
      const next = getTargetRoom({ ...data, arrivesAt: now + duration });
      snapshot = replaceEqualDeep(snapshot, next);
      lastTick = now;

      return snapshot;
    };
  }, [data, duration]);

  return useSyncExternalStore(
    data ? subscribeToTimer : subscribeToNothing,
    getSnapshot,
  );
};
