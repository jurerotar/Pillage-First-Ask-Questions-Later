import { useMutation } from '@tanstack/react-query';
import { use } from 'react';
import { notificationPreferencesCacheKey } from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api/api-context';
import { invalidateQueries } from 'app/utils/react-query';

type UpdateNotificationPreferenceArgs = {
  notificationId: string;
  browserEnabled?: boolean | null;
  toastEnabled?: boolean | null;
};

export const useUpdateNotificationPreference = () => {
  const { apiClient } = use(ApiContext);

  return useMutation({
    mutationFn: async ({
      notificationId,
      ...body
    }: UpdateNotificationPreferenceArgs) => {
      await apiClient.patch('/me/notification-preferences/:notificationId', {
        path: { notificationId },
        body,
      });
    },
    onSuccess: async (_, _args, _onMutateResult, context) => {
      await invalidateQueries(context, [[notificationPreferencesCacheKey]]);
    },
  });
};
