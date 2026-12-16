import type { GameEvent } from '@pillage-first/types/models/game-event';
import {
  clearKickCallback,
  markNeedsRescan,
  registerKickCallback,
  resetSchedulerSignalForTesting,
  takeNeedsRescan,
} from './scheduler-signal';

export type SchedulerDataSource = {
  getPastEventIds: (now: number, limit?: number) => GameEvent['id'][];
  getNextEvent: () => Pick<GameEvent, 'id' | 'resolvesAt'> | null;
  resolveEvent: (id: GameEvent['id']) => void;
  resolveEvents: (ids: Iterable<GameEvent['id']>) => void;
};

const MAX_TIMER_SLICE_MS = 15_000;

let nextDeadline: number | null = null;
let scheduledTimeout: ReturnType<typeof globalThis.setTimeout> | null = null;
let pendingKickTimeout: ReturnType<typeof globalThis.setTimeout> | null = null;
let schedulingInProgress = false;
let isCancelled = false;

const clearScheduledTimeout = (): void => {
  nextDeadline = null;
  if (scheduledTimeout !== null) {
    globalThis.clearTimeout(scheduledTimeout);
    scheduledTimeout = null;
  }
};

const clearPendingKickTimeout = (): void => {
  if (pendingKickTimeout !== null) {
    globalThis.clearTimeout(pendingKickTimeout);
    pendingKickTimeout = null;
  }
};

/** @internal only for testing */
export const resetSchedulerForTesting = (): void => {
  clearScheduledTimeout();
  clearPendingKickTimeout();
  schedulingInProgress = false;
  isCancelled = false;
  resetSchedulerSignalForTesting();
};

export const cancelScheduling = (): void => {
  isCancelled = true;

  clearScheduledTimeout();
  clearPendingKickTimeout();
  clearKickCallback();
};

function* pendingEventIds(
  dataSource: SchedulerDataSource,
  firstBatch: GameEvent['id'][],
): Generator<GameEvent['id']> {
  let pastEventIds = firstBatch;

  while (pastEventIds.length > 0) {
    let nextLimit: number | undefined;

    for (const id of pastEventIds) {
      if (isCancelled) {
        return;
      }

      yield id;

      if (takeNeedsRescan()) {
        // Avoid repeatedly fetching a full batch when the first event reorders it.
        if (id === pastEventIds[0]) {
          nextLimit = 1;
        }
        break;
      }
    }

    if (isCancelled) {
      return;
    }

    // The resolver consumes this iterator inside its transaction, so this read
    // can see follow-ups inserted by events that have not been committed yet.
    pastEventIds = dataSource.getPastEventIds(Date.now(), nextLimit);
  }
}

const armEventTimeout = (
  dataSource: SchedulerDataSource,
  next: Pick<GameEvent, 'id' | 'resolvesAt'>,
): void => {
  const delay = Math.min(
    MAX_TIMER_SLICE_MS,
    Math.max(0, next.resolvesAt - Date.now()),
  );

  scheduledTimeout = globalThis.setTimeout(() => {
    scheduledTimeout = null;

    if (isCancelled) {
      return;
    }

    // The timer's elapsed time may differ from wall-clock time after sleep.
    if (Date.now() < next.resolvesAt) {
      armEventTimeout(dataSource, next);
      return;
    }

    try {
      dataSource.resolveEvent(next.id);
    } catch (error) {
      console.error(error);
    }

    scheduleNextEvent(dataSource);
  }, delay);
};

export const scheduleNextEvent = (dataSource: SchedulerDataSource): void => {
  // If we've been canceled, bail out immediately.
  if (isCancelled) {
    return;
  }

  clearScheduledTimeout();
  clearPendingKickTimeout();

  // If another schedule run is in progress, request a rescan and return.
  if (schedulingInProgress) {
    markNeedsRescan();
    return;
  }

  schedulingInProgress = true;
  try {
    takeNeedsRescan();
    const pastEventIds = dataSource.getPastEventIds(Date.now());

    if (pastEventIds.length > 0) {
      dataSource.resolveEvents(pendingEventIds(dataSource, pastEventIds));
    }

    if (isCancelled) {
      return;
    }

    const next = dataSource.getNextEvent();

    if (!next) {
      return;
    }

    nextDeadline = next.resolvesAt;
    armEventTimeout(dataSource, next);
  } catch (error) {
    // Let the next request retry a failed scan without starting a timer loop.
    nextDeadline = Date.now();
    throw error;
  } finally {
    schedulingInProgress = false;

    // If a request arrived while we were finishing, consume and restart.
    if (!isCancelled && takeNeedsRescan()) {
      scheduleNextEvent(dataSource);
    }
  }
};

export const scheduleIfDue = (dataSource: SchedulerDataSource): void => {
  // A queued kick means a write may have moved the deadline earlier.
  if (
    pendingKickTimeout !== null ||
    (nextDeadline !== null && Date.now() >= nextDeadline)
  ) {
    scheduleNextEvent(dataSource);
  }
};

export const kickSchedulerNow = (dataSource: SchedulerDataSource): void => {
  // Always mark so scheduleNextEvent loop knows something changed.
  markNeedsRescan();

  // An active scan consumes the flag between events or before it exits.
  if (isCancelled || schedulingInProgress) {
    return;
  }

  // If a timeout is currently scheduled, clear it so we don't wait for the old firing.
  clearScheduledTimeout();

  if (pendingKickTimeout !== null) {
    return;
  }

  // Call scheduleNextEvent asynchronously to avoid reentrancy with the caller's DB transaction.
  // Using setTimeout 0 gives the runtime a tick to let a committed transaction flush.
  pendingKickTimeout = globalThis.setTimeout(() => {
    pendingKickTimeout = null;

    // Defensive: do nothing if shutdown happened meanwhile
    if (isCancelled) {
      return;
    }
    // scheduleNextEvent has internal guards for schedulingInProgress
    scheduleNextEvent(dataSource);
  }, 0);
};

export const initScheduler = (dataSource: SchedulerDataSource): void => {
  registerKickCallback(() => kickSchedulerNow(dataSource));
};
