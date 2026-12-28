import type { GameEvent, GameEventType } from './models/game-event';
import type { ScheduledConstructionCancellationReport } from './models/report';
import type { Tile } from './models/tile';
import type { Village } from './models/village';

type EventKey =
  | 'event:database-initialization-success'
  | 'event:database-initialization-error'
  | 'event:success'
  | 'event:error'
  | 'event:created'
  | 'scheduled-building-construction:cancelled';

export type ApiNotificationEvent = {
  eventKey: EventKey;
};

export type SerializedError = {
  name: string;
  message: string;
  stack?: string;
  cause?: SerializedError | string;
  context?: Record<string, string>;
};

type ApiErrorEvent = ApiNotificationEvent & { error: SerializedError };
export type DatabaseInitializationErrorEvent = ApiErrorEvent;
export type ControllerErrorEvent = ApiErrorEvent;

export type EventApiNotificationEvent<
  T extends GameEventType | undefined = undefined,
> = GameEvent<T> &
  ApiNotificationEvent & {
    affectedVillageIds: (Village['id'] | null)[];
    affectedTileIds: Tile['id'][];
  };

export type ScheduledBuildingConstructionCancellationReason =
  ScheduledConstructionCancellationReport['reason'];

export type ScheduledBuildingConstructionCancelledNotificationEvent = Pick<
  ScheduledConstructionCancellationReport,
  | 'villageId'
  | 'buildingId'
  | 'buildingFieldId'
  | 'level'
  | 'reason'
  | 'reasonDetail'
> & {
  eventKey: 'scheduled-building-construction:cancelled';
};
