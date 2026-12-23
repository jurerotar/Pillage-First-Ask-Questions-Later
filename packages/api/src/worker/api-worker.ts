import 'zod/compile';
import type {
  ApiNotificationEvent,
  ControllerErrorEvent,
  DatabaseInitializationErrorEvent,
} from '@pillage-first/types/api-events';
import { serializeError } from '@pillage-first/utils/errors';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  cancelScheduling,
  initScheduler,
  type SchedulerDataSource,
  scheduleIfDue,
  scheduleNextEvent,
} from '../http/events/scheduler/scheduler';
import { createSchedulerDataSource } from '../http/events/scheduler/scheduler-data-source';
import { closeWorkerDatabase, openWorkerDatabase } from './database';
import {
  postWorkerMessage,
  setNotificationPort,
  setShouldPostNotifications,
} from './notification-port';

let matchRoute: typeof import('../http/route-matcher').matchRoute;
let dbFacade: DbFacade | null = null;
let schedulerDataSource: SchedulerDataSource | null = null;

const processDueEvents = (): void => {
  if (!schedulerDataSource) {
    return;
  }

  try {
    scheduleIfDue(schedulerDataSource);
  } catch (error) {
    console.error(error);
  }
};

const getInitializedDatabase = (): DbFacade => {
  if (dbFacade === null) {
    throw new Error('API worker database is not initialized');
  }

  return dbFacade;
};

globalThis.addEventListener('message', async (event: MessageEvent) => {
  const { data } = event;
  const { type } = data;

  switch (type) {
    case 'WORKER_INIT': {
      try {
        const [port] = event.ports;

        if (!port) {
          throw new Error('Missing notification port during worker init');
        }

        setNotificationPort(port);

        const { serverSlug } = data;

        const [database, matcher] = await Promise.all([
          openWorkerDatabase(serverSlug),
          import('../http/route-matcher'),
        ]);

        dbFacade = database;
        matchRoute = matcher.matchRoute;

        schedulerDataSource = createSchedulerDataSource(dbFacade);

        initScheduler(schedulerDataSource);
        scheduleNextEvent(schedulerDataSource);

        postWorkerMessage(
          {
            eventKey: 'event:database-initialization-success',
          } satisfies ApiNotificationEvent,
          { force: true },
        );
        break;
      } catch (error) {
        postWorkerMessage(
          {
            eventKey: 'event:database-initialization-error',
            error: serializeError(error),
          } satisfies DatabaseInitializationErrorEvent,
          { force: true },
        );
        break;
      }
    }
    case 'WORKER_START_NOTIFICATION_POSTING': {
      setShouldPostNotifications(true);
      break;
    }
    case 'WORKER_STOP_NOTIFICATION_POSTING': {
      setShouldPostNotifications(false);
      break;
    }
    case 'WORKER_MESSAGE': {
      const [port] = event.ports;
      const { url, method, body } = data;

      try {
        const database = getInitializedDatabase();
        processDueEvents();

        const {
          controller,
          context,
          path,
          query,
          body: parsedBody,
          url: rawUrl,
        } = matchRoute(url, method, body, data.context);

        const result = controller(database, {
          context,
          path,
          query,
          body: parsedBody as never,
          url: rawUrl,
        });

        const transfer =
          result instanceof Uint8Array
            ? [result.buffer]
            : result instanceof ArrayBuffer
              ? [result]
              : [];

        port.postMessage(
          {
            data: result,
          },
          transfer,
        );

        break;
      } catch (error) {
        console.error(error);
        const errorEvent = {
          eventKey: 'event:error',
          error: serializeError(error),
        } satisfies ControllerErrorEvent;

        port.postMessage(errorEvent);
        postWorkerMessage(errorEvent);
        break;
      }
    }
    case 'WORKER_CLOSE': {
      setShouldPostNotifications(false);
      cancelScheduling();

      if (dbFacade !== null) {
        closeWorkerDatabase(dbFacade);
      }

      dbFacade = null;
      schedulerDataSource = null;

      postWorkerMessage({ type: 'WORKER_CLOSE_SUCCESS' }, { force: true });
      break;
    }
  }
});
