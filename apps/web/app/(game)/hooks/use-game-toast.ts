import { useCallback } from 'react';
import { type ExternalToast, toast } from 'sonner';
import { isGameNotificationEnabled } from './notifications/use-game-notification-preferences';
import { useGetNotificationPreference } from './notifications/use-get-notification-preference';

type GameToastOptions = Omit<ExternalToast, 'id'> & {
  variant?: 'success' | 'warning' | 'error';
};

export const useGameToast = () => {
  const getNotificationPreference = useGetNotificationPreference();

  return useCallback(
    (
      id: string,
      message: Parameters<typeof toast>[0],
      { variant, ...options }: GameToastOptions = {},
    ) => {
      if (
        variant !== 'error' &&
        (!isGameNotificationEnabled('toast') ||
          getNotificationPreference(id)?.toastEnabled === false)
      ) {
        return;
      }

      const showToast = variant ? toast[variant] : toast;
      return showToast(message, { ...options, id });
    },
    [getNotificationPreference],
  );
};
