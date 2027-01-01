import { z } from 'zod';
import type {
  GameEvent,
  GameEventType,
} from '@pillage-first/types/models/game-event';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { getEventResolver } from '../http/events/resolver-registry';
import { insertEvents } from '../utils/insert-events';

export const getCreationRules = (
  database: DbFacade,
  event: GameEvent<GameEventType>,
) => {
  return getEventResolver(event.type).create(database, event);
};

export const insertEventFixture = (
  database: DbFacade,
  event: GameEvent<GameEventType>,
): number => {
  insertEvents(database, [event]);

  return database.selectValue({
    sql: 'SELECT last_insert_rowid()',
    schema: z.number(),
  })!;
};

export const insertEventsWithSideEffects = (
  database: DbFacade,
  events: GameEvent<GameEventType>[],
): void => {
  const now = Date.now();

  for (const event of events) {
    getCreationRules(database, event).insert(
      event.startsAt,
      event.duration,
      now,
    );
  }
};

export const getDatabaseChangeCount = (database: DbFacade) => {
  return database.selectValue({
    sql: 'SELECT total_changes();',
    schema: z.number(),
  })!;
};
