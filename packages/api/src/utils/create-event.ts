import type { EventApiNotificationEvent } from '@pillage-first/types/api-events';
import { createEventDtoSchema } from '@pillage-first/types/dtos/event';
import type {
  GameEvent,
  GameEventType,
} from '@pillage-first/types/models/game-event';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import type { CreateEvents, EventCreationArgs } from '../http/events/resolver';
import { getEventResolver } from '../http/events/resolver-registry';
import {
  markNeedsRescan,
  triggerKick,
} from '../http/events/scheduler/scheduler-signal';
import { selectNextEventResolutionQuery } from '../queries/event-queries';
import {
  areWorkerNotificationsEnabled,
  postWorkerMessage,
} from '../worker/notification-port';
import { subtractResourceSiteResourcesAt } from './resource-site';
import { getVillageTileId } from './village';
import { numberSchema } from './zod/primitive-schemas';

export const createEvents: CreateEvents = (database, args) => {
  createEventsInternal(database, args, 'external');
};

export const createFollowUpEvents: CreateEvents = (database, args) => {
  createEventsInternal(database, args, 'followUp');
};

const createEventsInternal = <T extends GameEventType>(
  database: DbFacade,
  args: EventCreationArgs<T>,
  source: 'external' | 'followUp',
) => {
  const parsedArgs = createEventDtoSchema.parse(args);

  const now = Date.now();

  const resolver = getEventResolver(parsedArgs.type).create(
    database,
    parsedArgs,
  );

  const errors = resolver.validate(now);

  if (errors.length > 0) {
    throw new Error(errors[0]);
  }

  const eventCost = resolver.cost();
  const startsAt = parsedArgs.startsAt ?? resolver.startTime();

  if (eventCost.some((cost) => cost > 0)) {
    const eventResourceSubtractionTimestamp = resolver.chargeAt(startsAt);

    const { villageId } = parsedArgs;
    const [woodCost, clayCost, ironCost, wheatCost] = eventCost;

    subtractResourceSiteResourcesAt(
      database,
      getVillageTileId(database, villageId!),
      eventResourceSubtractionTimestamp,
      ({ currentWood, currentClay, currentIron, currentWheat }) => {
        if (
          woodCost > currentWood ||
          clayCost > currentClay ||
          ironCost > currentIron ||
          wheatCost > currentWheat
        ) {
          throw new Error('Not enough resources');
        }

        return eventCost;
      },
    );
  }

  const duration =
    parsedArgs.duration ?? Math.ceil(resolver.duration(startsAt));
  const createdImmediate = startsAt + duration <= now;

  // The scheduler already reads the next deadline after resolving events.
  const nextResolutionAt =
    source === 'external' && !createdImmediate
      ? database.selectValue({
          sql: selectNextEventResolutionQuery,
          bind: { $now: now },
          schema: numberSchema,
        })
      : undefined;

  const [earliestEvent] = resolver.insert(startsAt, duration, now);

  if (areWorkerNotificationsEnabled()) {
    postWorkerMessage({
      eventKey: 'event:created',
      ...(earliestEvent as GameEvent),
      // Creating events doesn't require this, because cache invalidation is already done by the frontend
      affectedVillageIds: [],
      affectedTileIds: [],
    } satisfies EventApiNotificationEvent);
  }

  if (source === 'followUp') {
    // A due follow-up can precede the remaining IDs in the current batch.
    if (createdImmediate) {
      markNeedsRescan();
    }
    return;
  }

  if (
    createdImmediate ||
    nextResolutionAt === undefined ||
    earliestEvent.resolvesAt < nextResolutionAt
  ) {
    triggerKick();
  }
};
