import { z } from 'zod';
import type { EventApiNotificationEvent } from '@pillage-first/types/api-events';
import { baseEventDtoSchema } from '@pillage-first/types/dtos/event';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  areWorkerNotificationsEnabled,
  postWorkerMessage,
} from '../../../worker/notification-port';
import { resolveEvent } from '../resolve-event';
import type { SchedulerDataSource } from './scheduler';

const getPastEventIdsSchema = baseEventDtoSchema.shape.id;
const FETCH_BATCH_SIZE = 64;
export const COMMIT_BATCH_SIZE = 1_024;

const getNextEventSchema = z.strictObject({
  id: baseEventDtoSchema.shape.id,
  resolvesAt: baseEventDtoSchema.shape.resolvesAt,
});

export const createSchedulerDataSource = (
  database: DbFacade,
): SchedulerDataSource => {
  return {
    getPastEventIds: (now: number, limit = FETCH_BATCH_SIZE) => {
      return database.selectValues({
        sql: 'SELECT id FROM events WHERE resolves_at <= $now ORDER BY resolves_at, id LIMIT $limit;',
        bind: { $now: now, $limit: limit },
        schema: getPastEventIdsSchema,
      });
    },
    getNextEvent: () => {
      return (
        database.selectObject({
          // Include events that became due after the last batch was read.
          sql: 'SELECT id, resolves_at AS resolvesAt FROM events ORDER BY resolves_at, id LIMIT 1;',
          schema: getNextEventSchema,
        }) ?? null
      );
    },
    resolveEvent: (id: GameEvent['id']) => {
      database.transaction((tx) => {
        resolveEvent(tx, id);
      });
    },
    resolveEvents: (ids: Iterable<GameEvent['id']>) => {
      const iterator = ids[Symbol.iterator]();
      let next = iterator.next();

      const resolveBatch = () => {
        const shouldNotify = areWorkerNotificationsEnabled();
        const notifications: EventApiNotificationEvent[] = [];
        let failure: { error: unknown } | undefined;

        database.transaction((tx) => {
          for (
            let count = 0;
            count < COMMIT_BATCH_SIZE && !next.done;
            count += 1
          ) {
            let notification: EventApiNotificationEvent | undefined;

            tx.exec({ sql: 'SAVEPOINT scheduler_event;' });

            try {
              const notifier = shouldNotify
                ? (event: EventApiNotificationEvent) => {
                    notification = event;
                  }
                : null;

              resolveEvent(tx, next.value, notifier);

              tx.exec({ sql: 'RELEASE scheduler_event;' });
            } catch (error) {
              tx.exec({ sql: 'ROLLBACK TO scheduler_event;' });
              tx.exec({ sql: 'RELEASE scheduler_event;' });

              failure = { error };

              if (notification?.eventKey === 'event:success') {
                notification = undefined;
              }
            }

            if (notification) {
              notifications.push(notification);
            }

            if (failure || count + 1 === COMMIT_BATCH_SIZE) {
              break;
            }

            // Advance lazily so cancellation/rescan checks happen after each event.
            try {
              next = iterator.next();
            } catch (error) {
              failure = { error };
              break;
            }
          }
        });

        // A failed COMMIT throws above and discards this chunk's notifications.
        for (const notification of notifications) {
          postWorkerMessage(notification);
        }

        if (failure) {
          throw failure.error;
        }
      };

      while (!next.done) {
        resolveBatch();
        if (!next.done) {
          // A full batch commits before the next lookup or event is pulled.
          next = iterator.next();
        }
      }
    },
  };
};
