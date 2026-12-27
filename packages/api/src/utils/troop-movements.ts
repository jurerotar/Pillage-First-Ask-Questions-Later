import { z } from 'zod';
import type {
  TroopMovementEvent,
  TroopMovementEventType,
} from '@pillage-first/types/models/game-event';
import { heroSchema } from '@pillage-first/types/models/hero';
import type { TroopAmounts } from '@pillage-first/types/models/troop';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { calculateTravelDuration } from '@pillage-first/utils/game/troop-movement-duration';
import { getDeveloperSettings } from '../cache/developer-settings-cache';
import { getEffectIds } from '../cache/effect-id-cache';
import type { CreateEvents, EventCreationArgs } from '../http/events/resolver';
import { selectTroopTravelDurationInputsQuery } from '../queries/effect-queries';
import { selectMovementTargetIsVillageOrOasisQuery } from '../queries/troop-movement-queries';
import { getVillageBuildingLevel } from './buildings';
import { hasAvailableTroops } from './reinforcements';
import { apiEffectsJsonSchema } from './zod/effect-schemas';
import { coercedBooleanSchema, numberSchema } from './zod/primitive-schemas';

export const createReturnMovement = (
  database: DbFacade,
  createEvents: CreateEvents,
  event: TroopMovementEvent,
  troops: TroopAmounts,
) => {
  if (Object.keys(troops).length === 0) {
    return;
  }

  createEvents<'troopMovementReturn'>(database, {
    type: 'troopMovementReturn',
    originalMovementType: event.type,
    startsAt: event.resolvesAt,
    villageId: event.villageId,
    originTileId: event.targetTileId,
    targetTileId: event.originTileId,
    troops,
  });
};

export const validateTroopDeparture = (
  database: DbFacade,
  {
    villageId,
    originTileId,
    troops,
  }: Pick<
    EventCreationArgs<TroopMovementEventType>,
    'villageId' | 'originTileId' | 'troops'
  >,
): string[] => {
  if (getVillageBuildingLevel(database, villageId, 'RALLY_POINT') < 1) {
    return ['A Rally Point is needed to send troops'];
  }

  if (!hasAvailableTroops(database, originTileId, originTileId, troops)) {
    return ['Not enough troops available'];
  }

  return [];
};

export const getMovementDuration = (
  database: DbFacade,
  calculateDuration: () => number,
) => {
  if (getDeveloperSettings(database).isInstantUnitTravelEnabled) {
    return 0;
  }

  return calculateDuration();
};

const troopTravelDurationInputsRowSchema = z.strictObject({
  effects: apiEffectsJsonSchema,
  mapSize: numberSchema,
  heroSpeed: heroSchema.shape.stats.shape.speed,
});

export const isVillageOrOasis = (database: DbFacade, targetTileId: number) => {
  return database.selectValue({
    sql: selectMovementTargetIsVillageOrOasisQuery,
    bind: { $target_tile_id: targetTileId },
    schema: coercedBooleanSchema,
  });
};

export const getTravelDuration = (
  database: DbFacade,
  event: EventCreationArgs<TroopMovementEventType>,
) => {
  const { villageId, targetTileId, originTileId, troops } = event;

  const { unitSpeed, unitSpeedAfter20Fields } = getEffectIds(database);

  const { effects, mapSize, heroSpeed } = database.selectObject({
    sql: selectTroopTravelDurationInputsQuery,
    bind: {
      $village_id: villageId,
      $unitSpeed: unitSpeed,
      $unitSpeedAfter20Fields: unitSpeedAfter20Fields,
    },
    schema: troopTravelDurationInputsRowSchema,
  })!;

  return calculateTravelDuration({
    targetTileId,
    originTileId,
    mapSize,
    troops,
    effects,
    heroSpeed,
  });
};
