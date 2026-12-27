import { describe, expect, test, vi } from 'vitest';
import {
  cancelScheduling,
  initScheduler,
  kickSchedulerNow,
  resetSchedulerForTesting,
  type SchedulerDataSource,
  scheduleIfDue,
  scheduleNextEvent,
} from '../scheduler';
import { triggerKick } from '../scheduler-signal';

const setupSchedulerTest = () => {
  vi.useFakeTimers();
  vi.setSystemTime(1000);
  resetSchedulerForTesting();

  const processed = vi.fn<(id: number) => void>();
  const source = {
    getPastEventIds: vi
      .fn<SchedulerDataSource['getPastEventIds']>()
      .mockReturnValue([]),
    getNextEvent: vi
      .fn<SchedulerDataSource['getNextEvent']>()
      .mockReturnValue(null),
    resolveEvent: vi.fn<SchedulerDataSource['resolveEvent']>(),
    resolveEvents: vi.fn<SchedulerDataSource['resolveEvents']>((ids) => {
      for (const id of ids) {
        processed(id);
      }
    }),
  };

  return {
    source,
    processed,
    [Symbol.dispose]: () => {
      cancelScheduling();
      vi.useRealTimers();
    },
  };
};

describe('scheduler', () => {
  test('passes due events to the batch resolver in order', () => {
    using context = setupSchedulerTest();
    const { source, processed } = context;

    source.getPastEventIds.mockReturnValueOnce([2, 1]);

    scheduleNextEvent(source);

    expect(processed.mock.calls).toStrictEqual([[2], [1]]);
  });

  test('rescans for events created during resolution', () => {
    using context = setupSchedulerTest();
    const { source, processed } = context;

    source.getPastEventIds.mockReturnValueOnce([1]).mockReturnValueOnce([2]);

    scheduleNextEvent(source);

    expect(processed.mock.calls).toStrictEqual([[1], [2]]);
  });

  test('checks cancellation between events in a batch', () => {
    using context = setupSchedulerTest();
    const { source, processed } = context;

    source.getPastEventIds.mockReturnValue([1, 2, 3]);
    processed.mockImplementation(() => cancelScheduling());

    scheduleNextEvent(source);

    expect(processed.mock.calls).toStrictEqual([[1]]);
  });

  test('a rescan interrupts the batch and uses the new event order', () => {
    using context = setupSchedulerTest();
    const { source, processed } = context;
    initScheduler(source);

    source.getPastEventIds
      .mockReturnValueOnce([1, 2])
      .mockReturnValueOnce([3, 2]);

    processed.mockImplementation((id) => {
      if (id === 1) {
        triggerKick();
      }
    });

    scheduleNextEvent(source);

    expect(processed.mock.calls).toStrictEqual([[1], [3], [2]]);
  });

  test('resolves the next event on time after multiple scheduling requests', () => {
    using context = setupSchedulerTest();
    const { source, processed } = context;
    initScheduler(source);

    source.getPastEventIds.mockReturnValueOnce([1]);
    source.getNextEvent.mockReturnValueOnce({ id: 2, resolvesAt: 2000 });
    processed.mockImplementation(() => {
      triggerKick();
      triggerKick();
    });

    scheduleNextEvent(source);
    vi.advanceTimersByTime(0);

    vi.advanceTimersByTime(1000);
    expect(source.resolveEvent.mock.calls).toStrictEqual([[2]]);
  });

  test('does not resolve a future event before its deadline', () => {
    using context = setupSchedulerTest();

    context.source.getNextEvent.mockReturnValueOnce({
      id: 1,
      resolvesAt: 2000,
    });

    scheduleNextEvent(context.source);

    vi.advanceTimersByTime(999);

    expect(context.source.resolveEvent).not.toHaveBeenCalled();
  });

  test('resolves a future event at its deadline', () => {
    using context = setupSchedulerTest();

    context.source.getNextEvent.mockReturnValueOnce({
      id: 1,
      resolvesAt: 2000,
    });

    scheduleNextEvent(context.source);

    vi.advanceTimersByTime(1000);

    expect(context.source.resolveEvent.mock.calls).toStrictEqual([[1]]);
  });

  test('a kick clears the previous event timer', () => {
    using context = setupSchedulerTest();

    context.source.getNextEvent.mockReturnValueOnce({
      id: 1,
      resolvesAt: 2000,
    });

    scheduleNextEvent(context.source);

    kickSchedulerNow(context.source);
    vi.advanceTimersByTime(1000);

    expect(context.source.resolveEvent).not.toHaveBeenCalled();
  });

  test('cancellation clears the event timer', () => {
    using context = setupSchedulerTest();

    context.source.getNextEvent.mockReturnValueOnce({
      id: 1,
      resolvesAt: 2000,
    });

    scheduleNextEvent(context.source);

    cancelScheduling();
    vi.advanceTimersByTime(1000);

    expect(context.source.resolveEvent).not.toHaveBeenCalled();
  });

  test('defers a reentrant schedule call until the current batch finishes', () => {
    using context = setupSchedulerTest();
    const { source, processed } = context;

    source.getPastEventIds
      .mockReturnValueOnce([1, 2])
      .mockReturnValueOnce([3, 2]);

    processed.mockImplementation((id) => {
      if (id !== 1) {
        return;
      }

      scheduleNextEvent(source);
    });

    scheduleNextEvent(source);

    expect(processed.mock.calls).toStrictEqual([[1], [3], [2]]);
  });

  test('propagates batch resolution errors', () => {
    using context = setupSchedulerTest();
    const error = new Error('Database error');

    context.source.getPastEventIds.mockReturnValueOnce([1]);
    context.source.resolveEvents.mockImplementationOnce(() => {
      throw error;
    });

    expect(() => scheduleNextEvent(context.source)).toThrow(error);
  });

  test('retries a failed batch on the next request', () => {
    using context = setupSchedulerTest();

    context.source.getPastEventIds.mockReturnValueOnce([1]);
    context.source.resolveEvents.mockImplementationOnce(() => {
      throw new Error('Database error');
    });

    expect(() => scheduleNextEvent(context.source)).toThrow();

    context.source.getPastEventIds.mockReturnValueOnce([1]);
    scheduleIfDue(context.source);

    expect(context.processed.mock.calls).toStrictEqual([[1]]);
  });

  test('continues scheduling after a timer-fired resolution error', () => {
    using context = setupSchedulerTest();
    using _log = vi.spyOn(console, 'error').mockReturnValue(undefined);

    context.source.getNextEvent
      .mockReturnValueOnce({ id: 1, resolvesAt: 2000 })
      .mockReturnValueOnce({ id: 2, resolvesAt: 3000 });

    context.source.resolveEvent.mockImplementationOnce(() => {
      throw new Error('Database error');
    });

    scheduleNextEvent(context.source);

    vi.advanceTimersByTime(2000);

    expect(context.source.resolveEvent.mock.calls).toStrictEqual([[1], [2]]);
  });

  test('slices long waits and resolves at the exact deadline', () => {
    using context = setupSchedulerTest();

    context.source.getNextEvent.mockReturnValueOnce({
      id: 1,
      resolvesAt: 61_000,
    });

    scheduleNextEvent(context.source);

    vi.advanceTimersByTime(59_999);
    expect(context.source.resolveEvent).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(context.source.resolveEvent.mock.calls).toStrictEqual([[1]]);
  });

  test('recovers promptly after the wall clock jumps forward during sleep', () => {
    using context = setupSchedulerTest();

    context.source.getNextEvent.mockReturnValueOnce({
      id: 1,
      resolvesAt: 3_601_000,
    });

    scheduleNextEvent(context.source);

    vi.setSystemTime(7_201_000);
    vi.advanceTimersByTime(15_000);

    expect(context.source.resolveEvent.mock.calls).toStrictEqual([[1]]);
  });

  test('runs an event that becomes due while earlier events are committing', () => {
    using context = setupSchedulerTest();
    const next = { id: 2, resolvesAt: 1003 };

    context.source.getPastEventIds.mockReturnValueOnce([1]);
    context.source.resolveEvents.mockImplementationOnce((ids) => {
      for (const id of ids) {
        context.processed(id);
      }

      vi.setSystemTime(1005);
    });
    context.source.getNextEvent.mockReturnValueOnce(next);

    scheduleNextEvent(context.source);
    vi.advanceTimersByTime(0);

    expect(context.processed.mock.calls).toStrictEqual([[1]]);
    expect(context.source.resolveEvent.mock.calls).toStrictEqual([[2]]);
  });

  test('catches up before a request and retires the old timer and deadline', () => {
    using context = setupSchedulerTest();
    const { source, processed } = context;

    source.getNextEvent.mockReturnValueOnce({ id: 1, resolvesAt: 2000 });
    scheduleNextEvent(source);
    vi.setSystemTime(2000);
    source.getPastEventIds.mockReturnValueOnce([1]);

    scheduleIfDue(source);
    expect(processed.mock.calls).toStrictEqual([[1]]);

    scheduleIfDue(source);
    vi.advanceTimersByTime(1000);
    expect(source.resolveEvent).not.toHaveBeenCalled();
  });

  test('consumes a pending kick before a request even when the old deadline is later', () => {
    using context = setupSchedulerTest();
    const { source, processed } = context;

    source.getNextEvent.mockReturnValueOnce({ id: 1, resolvesAt: 2000 });
    scheduleNextEvent(source);
    kickSchedulerNow(source);
    source.getPastEventIds.mockReturnValueOnce([2]);

    scheduleIfDue(source);
    expect(processed.mock.calls).toStrictEqual([[2]]);
  });
});
