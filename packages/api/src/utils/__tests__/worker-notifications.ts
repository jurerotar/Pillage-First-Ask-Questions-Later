import { vi } from 'vitest';
import {
  areWorkerNotificationsEnabled,
  setNotificationPort,
  setShouldPostNotifications,
} from '../../worker/notification-port';

export const captureWorkerNotifications = (enabled = true) => {
  const { port1, port2 } = new MessageChannel();
  const previous = areWorkerNotificationsEnabled();
  const postMessage = vi.spyOn(port1, 'postMessage');

  setNotificationPort(port1);
  setShouldPostNotifications(enabled);

  return {
    postMessage,
    [Symbol.dispose]() {
      setShouldPostNotifications(previous);
      setNotificationPort(null);

      postMessage.mockRestore();
      port1.close();
      port2.close();
    },
  };
};
