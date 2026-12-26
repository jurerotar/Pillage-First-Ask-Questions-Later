import { expect, test, vi } from 'vitest';
import { z } from 'zod';
import { prepareTestDatabase } from '@pillage-first/api/testing';
import { createTrapperCageProductionEventMock } from '@pillage-first/mocks/event';
import type { EventApiNotificationEvent } from '@pillage-first/types/api-events';
import {
  createEvents,
  createFollowUpEvents,
} from '../../../../utils/create-event';
import { insertEvents } from '../../../../utils/insert-events';
import * as notifications from '../../../../worker/notification-port';
import { resolveEvent } from '../../resolve-event';
import { resetSchedulerForTesting, scheduleNextEvent } from '../scheduler';
import {
  COMMIT_BATCH_SIZE,
  createSchedulerDataSource,
} from '../scheduler-data-source';
import { takeNeedsRescan } from '../scheduler-signal';

vi.mock('../../resolve-event', () => ({ resolveEvent: vi.fn() }));

const message = (
  id: number,
  eventKey: 'event:success' | 'event:error' = 'event:success',
): EventApiNotificationEvent => ({
  ...createTrapperCageProductionEventMock({
    id,
    batchId: `test-batch-${id}`,
    villageId: 1,
    startsAt: 1000,
    duration: 1000,
  }),
  eventKey,
  affectedVillageIds: [],
  affectedTileIds: [],
});

const setup = async () => {
  const database = await prepareTestDatabase();

  database.exec({ sql: 'DELETE FROM events;' });

  database.exec({
    sql: 'CREATE TEMP TABLE resolved_events (id INTEGER PRIMARY KEY);',
  });

  const resolver = vi.mocked(resolveEvent);

  resolver.mockReset().mockImplementation((tx, id, notify) => {
    tx.exec({
      sql: 'INSERT INTO resolved_events VALUES ($id);',
      bind: { $id: id },
    });

    notify?.(message(id));
  });

  const post = vi
    .spyOn(notifications, 'postWorkerMessage')
    .mockReturnValue(undefined);
  const notificationsEnabled = vi
    .spyOn(notifications, 'areWorkerNotificationsEnabled')
    .mockReturnValue(true);

  const source = createSchedulerDataSource(database);

  const resolvedIds = () =>
    database.selectValues({
      sql: 'SELECT id FROM resolved_events ORDER BY id;',
      schema: z.number(),
    });

  const failOn = (failedId: number, error: unknown) => {
    resolver.mockImplementation((tx, id, notify) => {
      tx.exec({
        sql: 'INSERT INTO resolved_events VALUES ($id);',
        bind: { $id: id },
      });

      notify?.(message(id, id === failedId ? 'event:error' : 'event:success'));

      if (id === failedId) {
        throw error;
      }
    });
  };

  return {
    database,
    source,
    resolver,
    post,
    notificationsEnabled,
    resolvedIds,
    failOn,
    [Symbol.dispose]: () => {
      post.mockRestore();
      notificationsEnabled.mockRestore();
      database.close();
    },
  };
};

test('getPastEventIds includes events due exactly now and excludes future events', async () => {
  using context = await setup();

  insertEvents(context.database, [
    createTrapperCageProductionEventMock({
      villageId: 1,
      startsAt: 0,
      duration: 1000,
    }),
    createTrapperCageProductionEventMock({
      villageId: 1,
      startsAt: 1000,
      duration: 1000,
    }),
    createTrapperCageProductionEventMock({
      villageId: 1,
      startsAt: 2000,
      duration: 1000,
    }),
  ]);

  const ids = context.database.selectValues({
    sql: 'SELECT id FROM events ORDER BY id;',
    schema: z.number(),
  });

  expect(context.source.getPastEventIds(2000)).toStrictEqual(ids.slice(0, 2));
});

test('getPastEventIds orders by resolution time, then ID', async () => {
  using context = await setup();

  insertEvents(context.database, [
    createTrapperCageProductionEventMock({
      villageId: 1,
      startsAt: 2000,
      duration: 1000,
    }),
    createTrapperCageProductionEventMock({
      villageId: 1,
      startsAt: 1000,
      duration: 1000,
    }),
    createTrapperCageProductionEventMock({
      villageId: 1,
      startsAt: 1000,
      duration: 1000,
    }),
  ]);

  const [first, second, third] = context.database.selectValues({
    sql: 'SELECT id FROM events ORDER BY id;',
    schema: z.number(),
  });

  expect(context.source.getPastEventIds(3000, 1)).toStrictEqual([second]);
  expect(context.source.getPastEventIds(3000)).toStrictEqual([
    second,
    third,
    first,
  ]);
});

const returnMovement = {
  type: 'troopMovementReturn',
  originalMovementType: 'troopMovementRaid',
  villageId: 1,
  originTileId: 2,
  targetTileId: 1,
  troops: { LEGIONNAIRE: 1 },
  startsAt: 1000,
  duration: 1000,
} as const;

test('an external event due exactly now wakes the scheduler without reading the next deadline', async () => {
  using context = await setup();
  using _clock = vi.spyOn(Date, 'now').mockReturnValue(2000);
  using selectValue = vi.spyOn(context.database, 'selectValue');

  resetSchedulerForTesting();
  createEvents<'troopMovementReturn'>(context.database, returnMovement);

  expect(takeNeedsRescan()).toBe(true);
  expect(selectValue).not.toHaveBeenCalled();
});

test('future external events wake the scheduler only when they advance the deadline', async () => {
  using context = await setup();
  using _clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
  const scheduleReturn = (duration: number) =>
    createEvents<'troopMovementReturn'>(context.database, {
      ...returnMovement,
      duration,
    });

  resetSchedulerForTesting();
  scheduleReturn(2000);
  expect(takeNeedsRescan()).toBe(true);

  scheduleReturn(3000);
  expect(takeNeedsRescan()).toBe(false);

  scheduleReturn(1000);
  expect(takeNeedsRescan()).toBe(true);
});

test('rescans inside the transaction and resolves an inserted follow-up before the rest', async () => {
  using context = await setup();
  using _clock = vi.spyOn(Date, 'now').mockReturnValue(4000);
  const { database, resolver, source } = context;
  using transaction = vi.spyOn(database, 'transaction');

  insertEvents(
    database,
    Array.from({ length: 65 }, (_, index) =>
      createTrapperCageProductionEventMock({
        villageId: 1,
        startsAt: index === 0 ? 0 : 2000,
        duration: 1000,
      }),
    ),
  );

  const ids = database.selectValues({
    sql: 'SELECT id FROM events ORDER BY resolves_at, id;',
    schema: z.number(),
  });
  const [first, ...remaining] = ids;
  expect(source.getPastEventIds(Date.now())).toStrictEqual(ids.slice(0, 64));

  let followUpId: number | undefined;
  resolver.mockImplementation((tx, id) => {
    tx.exec({ sql: 'DELETE FROM events WHERE id = $id;', bind: { $id: id } });
    if (id === first) {
      createFollowUpEvents<'troopMovementReturn'>(tx, returnMovement);
      followUpId = tx.selectValue({
        sql: 'SELECT id FROM events WHERE resolves_at = 2000;',
        schema: z.number(),
      });
    }
  });

  resetSchedulerForTesting();
  try {
    scheduleNextEvent(source);
  } finally {
    resetSchedulerForTesting();
  }

  expect(followUpId).toBeTypeOf('number');
  expect(resolver.mock.calls.map(([, id]) => id)).toStrictEqual([
    first,
    followUpId,
    ...remaining,
  ]);
  expect(source.getPastEventIds(Date.now())).toStrictEqual([]);
  expect(transaction).toHaveBeenCalledTimes(1);
});

test('schedules a future return ahead of a later event without rescanning the batch', async () => {
  using context = await setup();
  const { database, resolver, source } = context;

  insertEvents(database, [
    createTrapperCageProductionEventMock({
      villageId: 1,
      startsAt: 0,
      duration: 1000,
    }),
    createTrapperCageProductionEventMock({
      villageId: 1,
      startsAt: 0,
      duration: 3000,
    }),
  ]);

  resolver.mockImplementation((tx, id) => {
    tx.exec({ sql: 'DELETE FROM events WHERE id = $id;', bind: { $id: id } });

    if (Date.now() === 1000) {
      createFollowUpEvents<'troopMovementReturn'>(tx, returnMovement);
      expect(takeNeedsRescan()).toBe(false);
    }
  });

  vi.useFakeTimers({ now: 1000 });
  resetSchedulerForTesting();

  try {
    scheduleNextEvent(source);
    expect(source.getNextEvent()?.resolvesAt).toBe(2000);

    vi.advanceTimersByTime(1000);

    expect(resolver).toHaveBeenCalledTimes(2);
    expect(source.getNextEvent()?.resolvesAt).toBe(3000);
  } finally {
    resetSchedulerForTesting();
    vi.useRealTimers();
  }
});

test('getNextEvent includes overdue events and breaks ties by ID', async () => {
  using context = await setup();

  insertEvents(
    context.database,
    [2000, 0, 0].map((startsAt) =>
      createTrapperCageProductionEventMock({
        villageId: 1,
        startsAt,
        duration: 1000,
      }),
    ),
  );

  const [id] = context.source.getPastEventIds(1000);
  expect(context.source.getNextEvent()).toStrictEqual({ id, resolvesAt: 1000 });
});

test('getNextEvent returns null for an empty queue', async () => {
  using context = await setup();

  expect(context.source.getNextEvent()).toBeNull();
});

test('single-event resolution commits its changes', async () => {
  using context = await setup();

  context.source.resolveEvent(1);

  expect(context.resolvedIds()).toStrictEqual([1]);
});

test('single-event resolution rolls back resolver changes on failure', async () => {
  using context = await setup();

  context.failOn(1, new Error('Resolver failed'));

  expect(() => context.source.resolveEvent(1)).toThrow();
  expect(context.resolvedIds()).toStrictEqual([]);
});

test('single-event failure restores the deleted event', async () => {
  using context = await setup();

  insertEvents(context.database, [
    createTrapperCageProductionEventMock({
      villageId: 1,
      startsAt: 1000,
      duration: 1000,
    }),
  ]);

  const [id] = context.source.getPastEventIds(2000);

  context.resolver.mockImplementation((tx, eventId) => {
    tx.exec({
      sql: 'DELETE FROM events WHERE id = $id;',
      bind: { $id: eventId },
    });

    throw new Error('Resolver failed');
  });

  expect(() => context.source.resolveEvent(id)).toThrow();
  expect(context.source.getPastEventIds(2000)).toStrictEqual([id]);
});

test('batch failure restores the deleted event', async () => {
  using context = await setup();

  insertEvents(context.database, [
    createTrapperCageProductionEventMock({
      villageId: 1,
      startsAt: 1000,
      duration: 1000,
    }),
  ]);

  const [id] = context.source.getPastEventIds(2000);

  context.resolver.mockImplementation((tx, eventId) => {
    tx.exec({
      sql: 'DELETE FROM events WHERE id = $id;',
      bind: { $id: eventId },
    });

    throw new Error('Resolver failed');
  });

  expect(() => context.source.resolveEvents([id])).toThrow();
  expect(context.source.getPastEventIds(2000)).toStrictEqual([id]);
});

test('an empty batch does not open a transaction', async () => {
  using context = await setup();
  using transaction = vi.spyOn(context.database, 'transaction');

  context.source.resolveEvents([]);

  expect(transaction).not.toHaveBeenCalled();
});

test.each([2, COMMIT_BATCH_SIZE - 1, COMMIT_BATCH_SIZE, COMMIT_BATCH_SIZE + 1])(
  '%i pending events commit in bounded batches without waiting for more events',
  async (count) => {
    using context = await setup();
    using transaction = vi.spyOn(context.database, 'transaction');

    context.source.resolveEvents(
      Array.from({ length: count }, (_, index) => index + 1),
    );

    expect(transaction).toHaveBeenCalledTimes(
      Math.ceil(count / COMMIT_BATCH_SIZE),
    );
    expect(context.resolvedIds()).toHaveLength(count);
  },
);

test('batch notifications are published only after commit', async () => {
  using context = await setup();
  const { transaction } = context.database;
  let committed = false;

  using _transaction = vi
    .spyOn(context.database, 'transaction')
    .mockImplementation((callback) => {
      transaction(callback);
      committed = true;
    });

  context.post.mockImplementation(() => {
    expect(committed).toBe(true);
  });

  context.source.resolveEvents([1, 2]);

  expect(context.post).toHaveBeenCalledTimes(2);
});

test('resolves a batch without collecting notifications when posting is disabled', async () => {
  using context = await setup();
  context.notificationsEnabled.mockReturnValue(false);
  const error = new Error('Resolver failed');
  context.failOn(2, error);

  expect(() => context.source.resolveEvents([1, 2])).toThrow(error);

  expect(
    context.resolver.mock.calls.map(([, id, notify]) => [id, notify]),
  ).toStrictEqual([
    [1, null],
    [2, null],
  ]);
  expect(context.resolvedIds()).toStrictEqual([1]);
  expect(context.post).not.toHaveBeenCalled();
});

test('publishes each batch before resolving the next batch', async () => {
  using context = await setup();
  const countAtDispatch: number[] = [];

  context.post.mockImplementation(() => {
    countAtDispatch.push(context.resolver.mock.calls.length);
  });

  context.source.resolveEvents(
    Array.from({ length: COMMIT_BATCH_SIZE + 1 }, (_, index) => index + 1),
  );

  expect(countAtDispatch).toStrictEqual([
    ...Array(COMMIT_BATCH_SIZE).fill(COMMIT_BATCH_SIZE),
    COMMIT_BATCH_SIZE + 1,
  ]);
});

test('publishes batch notifications in resolution order', async () => {
  using context = await setup();

  context.source.resolveEvents([3, 1, 2]);

  expect(
    context.post.mock.calls.map(([notification]) => notification),
  ).toStrictEqual([message(3), message(1), message(2)]);
});

test('consumes event IDs lazily between resolutions', async () => {
  using context = await setup();

  function* ids() {
    yield 1;

    if (context.resolvedIds().includes(1)) {
      yield 2;
    }
  }

  context.source.resolveEvents(ids());

  expect(context.resolvedIds()).toStrictEqual([1, 2]);
});

test('commits the resolved prefix when a rescan fails', async () => {
  using context = await setup();
  const failure = new Error('Overdue event lookup failed');

  function* ids() {
    yield 1;
    throw failure;
  }

  expect(() => context.source.resolveEvents(ids())).toThrow(failure);
  expect(context.resolvedIds()).toStrictEqual([1]);
  expect(context.post).toHaveBeenCalledExactlyOnceWith(message(1));
});

test('rolls back the failing event while retaining the successful prefix', async () => {
  using context = await setup();

  context.failOn(2, new Error('Resolver failed'));

  expect(() => context.source.resolveEvents([1, 2, 3])).toThrow();
  expect(context.resolvedIds()).toStrictEqual([1]);
});

test('stops resolving events after a failure', async () => {
  using context = await setup();

  context.failOn(2, new Error('Resolver failed'));

  expect(() => context.source.resolveEvents([1, 2, 3])).toThrow();
  expect(context.resolver.mock.calls.map(([, id]) => id)).toStrictEqual([1, 2]);
});

test('publishes the error notification after committing the successful prefix', async () => {
  using context = await setup();

  context.failOn(2, new Error('Resolver failed'));

  const { transaction } = context.database;
  let committed = false;

  using _transaction = vi
    .spyOn(context.database, 'transaction')
    .mockImplementation((callback) => {
      transaction(callback);
      committed = true;
    });

  context.post.mockImplementation(() => {
    expect(committed).toBe(true);
  });

  expect(() => context.source.resolveEvents([1, 2])).toThrow();
  expect(
    context.post.mock.calls.map(([notification]) => notification),
  ).toStrictEqual([message(1), message(2, 'event:error')]);
});

test('rethrows the original batch resolution error', async () => {
  using context = await setup();
  const error = new Error('Resolver failed');

  context.failOn(1, error);

  expect(() => context.source.resolveEvents([1])).toThrow(error);
});

test('handles a resolver throwing undefined as a failure', async () => {
  using context = await setup();

  context.failOn(1, undefined);

  let threw = false;

  try {
    context.source.resolveEvents([1, 2]);
  } catch {
    threw = true;
  }

  expect(threw).toBe(true);
  expect(context.resolvedIds()).toStrictEqual([]);
});

test('a failed event can be retried without duplicating prior changes', async () => {
  using context = await setup();

  context.failOn(2, new Error('Resolver failed'));

  expect(() => context.source.resolveEvents([1, 2])).toThrow();

  context.failOn(-1, undefined);
  context.source.resolveEvents([2, 3]);

  expect(context.resolvedIds()).toStrictEqual([1, 2, 3]);
});

const abortTransaction = (
  database: Awaited<ReturnType<typeof prepareTestDatabase>>,
) => {
  const { transaction } = database;

  return vi.spyOn(database, 'transaction').mockImplementation((callback) => {
    transaction((tx) => {
      callback(tx);
      throw new Error('Abort before commit');
    });
  });
};

test('an outer transaction failure rolls back the entire batch', async () => {
  using context = await setup();

  using _transaction = abortTransaction(context.database);

  expect(() => context.source.resolveEvents([1, 2])).toThrow(
    'Abort before commit',
  );
  expect(context.resolvedIds()).toStrictEqual([]);
});

test('an outer transaction failure discards queued notifications', async () => {
  using context = await setup();

  using _transaction = abortTransaction(context.database);

  expect(() => context.source.resolveEvents([1, 2])).toThrow();
  expect(context.post).not.toHaveBeenCalled();
});

test('a rejected commit discards queued notifications', async () => {
  using context = await setup();

  context.database.execMulti({
    sql: `
      PRAGMA foreign_keys = ON;
      CREATE TEMP TABLE parents (id INTEGER PRIMARY KEY);
      CREATE TEMP TABLE children (
        parent_id INTEGER REFERENCES parents(id) DEFERRABLE INITIALLY DEFERRED
      );
    `,
  });

  context.resolver.mockImplementation((tx, id, notify) => {
    tx.exec({ sql: 'INSERT INTO children VALUES (1);' });
    notify?.(message(id));
  });

  expect(() => context.source.resolveEvents([1])).toThrow(
    /FOREIGN KEY constraint failed/u,
  );
  expect(context.post).not.toHaveBeenCalled();
});

test('a later batch failure retains previously committed batches', async () => {
  using context = await setup();

  context.failOn(COMMIT_BATCH_SIZE + 1, new Error('Resolver failed'));

  const ids = Array.from(
    { length: COMMIT_BATCH_SIZE + 1 },
    (_, index) => index + 1,
  );

  expect(() => context.source.resolveEvents(ids)).toThrow();
  expect(context.resolvedIds()).toStrictEqual(ids.slice(0, COMMIT_BATCH_SIZE));
});
