let notificationPort: MessagePort | null = null;
let shouldPostNotifications = false;

export const setNotificationPort = (port: MessagePort | null): void => {
  notificationPort = port;
  notificationPort?.start();
};

export const setShouldPostNotifications = (value: boolean): void => {
  shouldPostNotifications = value;
};

export const areWorkerNotificationsEnabled = (): boolean => {
  return shouldPostNotifications;
};

export const postWorkerMessage = (
  message: unknown,
  options?: { force?: boolean },
): void => {
  if (!options?.force && !shouldPostNotifications) {
    return;
  }

  notificationPort?.postMessage(message);
};
