import { useSuspenseQuery } from '@tanstack/react-query';
import { use, useCallback } from 'react';
import { notificationPreferencesCacheKey } from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api/api-context';

export const useGetNotificationPreference = () => {
  const { apiClient } = use(ApiContext);

  const { data: notificationPreferences } = useSuspenseQuery({
    queryKey: [notificationPreferencesCacheKey],
    queryFn: async () => {
      const { data } = await apiClient.get('/me/notification-preferences');

      return new Map(
        data.map(({ notificationId, ...channels }) => [
          notificationId,
          channels,
        ]),
      );
    },
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  });

  return useCallback(
    (notificationId: string) => notificationPreferences.get(notificationId),
    [notificationPreferences],
  );
};
