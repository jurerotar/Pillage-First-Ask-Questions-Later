import ApiWorker from '@pillage-first/api?worker&url';
import type { Server } from '@pillage-first/types/models/server';
import { deserializeError } from '@pillage-first/utils/errors';
import { isFileSystemLockError } from '@pillage-first/utils/opfs-lock-retry';
import {
  isDatabaseInitializationErrorNotificationMessageEvent,
  isDatabaseInitializationSuccessNotificationMessageEvent,
} from 'app/(game)/providers/api/guards/api-notification-event-guards';
import { acquireGameWorldLock } from 'app/utils/middleware';

type WorkerNotificationListener = (event: MessageEvent) => void;

export type ApiWorkerHandle = {
  apiWorker: Worker;
  closeApiWorker: () => Promise<void>;
  subscribeToApiWorkerNotifications: (
    listener: WorkerNotificationListener,
  ) => () => void;
};

const apiWorkerHandles = new Map<Server['slug'], Promise<ApiWorkerHandle>>();

const createApiWorkerHandle = (
  serverSlug: Server['slug'],
  worker: Worker,
  notificationPort: MessagePort,
  releaseLock: () => Promise<void>,
): ApiWorkerHandle => {
  let subscriberCount = 0;
  let isClosed = false;
  // Multiple UI paths can request shutdown during navigation/unmount; only send one close request to the worker.
  let closePromise: Promise<void> | null = null;

  const subscribeToApiWorkerNotifications = (
    listener: WorkerNotificationListener,
  ) => {
    notificationPort.addEventListener('message', listener);

    if (subscriberCount === 0) {
      worker.postMessage({ type: 'WORKER_START_NOTIFICATION_POSTING' });
    }

    subscriberCount += 1;

    return () => {
      notificationPort.removeEventListener('message', listener);
      subscriberCount = Math.max(0, subscriberCount - 1);

      if (!isClosed && subscriberCount === 0) {
        worker.postMessage({ type: 'WORKER_STOP_NOTIFICATION_POSTING' });
      }
    };
  };

  const closeApiWorker = () => {
    // Reuse the in-flight close so duplicate callers wait for the same database/OPFS cleanup.
    closePromise ??= new Promise<void>((resolve) => {
      const handleClose = ({ data }: MessageEvent) => {
        if (data?.type !== 'WORKER_CLOSE_SUCCESS') {
          return;
        }

        notificationPort.removeEventListener('message', handleClose);
        isClosed = true;
        subscriberCount = 0;
        notificationPort.close();
        worker.terminate();
        resolve(
          releaseLock().then(() => {
            apiWorkerHandles.delete(serverSlug);
          }),
        );
      };

      notificationPort.addEventListener('message', handleClose);
      worker.postMessage({ type: 'WORKER_CLOSE' });
    });

    return closePromise;
  };

  return {
    apiWorker: worker,
    closeApiWorker,
    subscribeToApiWorkerNotifications,
  };
};

const createWorkerWithReadySignal = (
  serverSlug: Server['slug'],
  releaseLock: () => Promise<void>,
): Promise<ApiWorkerHandle> => {
  return new Promise((resolve, reject) => {
    const worker = new Worker(ApiWorker, { type: 'module' });
    const { port1, port2 } = new MessageChannel();

    port1.start();

    const failInitialization = (error: Error) => {
      worker.removeEventListener('error', handleWorkerError);
      port1.close();
      worker.terminate();
      reject(error);
    };

    const handleWorkerError = (event: ErrorEvent) => {
      failInitialization(
        new Error(event.message || 'Failed to load API worker'),
      );
    };

    const handleWorkerInitializationMessage = (event: MessageEvent) => {
      if (isDatabaseInitializationSuccessNotificationMessageEvent(event)) {
        port1.removeEventListener('message', handleWorkerInitializationMessage);
        worker.removeEventListener('error', handleWorkerError);
        resolve(createApiWorkerHandle(serverSlug, worker, port1, releaseLock));
      }

      if (isDatabaseInitializationErrorNotificationMessageEvent(event)) {
        port1.removeEventListener('message', handleWorkerInitializationMessage);

        const { error } = event.data;
        failInitialization(deserializeError(error));
      }
    };

    worker.addEventListener('error', handleWorkerError);
    port1.addEventListener('message', handleWorkerInitializationMessage);

    worker.postMessage(
      {
        type: 'WORKER_INIT',
        serverSlug,
      },
      [port2],
    );
  });
};

const openLockedWorker = async (
  serverSlug: string,
): Promise<ApiWorkerHandle> => {
  const releaseLock = await acquireGameWorldLock(serverSlug);

  // OPFS may still be releasing a previous document's handles after reload.
  const retryDelays = [100, 300];

  for (let attempt = 0; ; attempt++) {
    try {
      return await createWorkerWithReadySignal(serverSlug, releaseLock);
    } catch (error) {
      const delay = retryDelays[attempt];

      if (!isFileSystemLockError(error) || delay === undefined) {
        await releaseLock();
        throw error;
      }

      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
};

export const getApiWorkerHandle = async (
  serverSlug: Server['slug'],
): Promise<ApiWorkerHandle> => {
  const existingHandle = apiWorkerHandles.get(serverSlug);

  // Just check whether the handle exists, parent will await it
  if (existingHandle !== undefined) {
    return existingHandle;
  }

  const handle = openLockedWorker(serverSlug).catch((error) => {
    apiWorkerHandles.delete(serverSlug);
    throw error;
  });

  apiWorkerHandles.set(serverSlug, handle);

  return handle;
};

export const closeAllApiWorkers = async (): Promise<void> => {
  const handles = [...apiWorkerHandles.values()];

  await Promise.allSettled(
    handles.map(async (handle) => {
      const { closeApiWorker } = await handle;
      await closeApiWorker();
    }),
  );
};
