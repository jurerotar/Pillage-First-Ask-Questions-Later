import { z } from 'zod';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type {
  TroopMovementEvent,
  TroopMovementEventType,
} from '@pillage-first/types/models/game-event';
import { heroSchema } from '@pillage-first/types/models/hero';
import type { ResourceBundle } from '@pillage-first/types/models/resource';
import type { TroopAmounts } from '@pillage-first/types/models/troop';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { calculateTravelDuration } from '@pillage-first/utils/game/troop-movement-duration';
import { getDeveloperSettings } from '../cache/developer-settings-cache';
import { getEffectIds } from '../cache/effect-id-cache';
import { getServer } from '../cache/server-cache';
import type { CreateEvents, EventCreationArgs } from '../http/events/resolver';
import { selectTroopTravelDurationInputsQuery } from '../queries/effect-queries';
import {
  selectFriendlyMovementTargetQuery,
  selectMovementTargetIsVillageOrOasisQuery,
} from '../queries/troop-movement-queries';
import { getVillageBuildingLevel } from './buildings';
import { hasAvailableTroops } from './reinforcements';
import { apiEffectsJsonSchema } from './zod/effect-schemas';
import { coercedBooleanSchema } from './zod/primitive-schemas';
import { troopTargetRowSchema } from './zod/troop-movement-schemas';

export const createReturnMovement = (
  database: DbFacade,
  createEvents: CreateEvents,
  event: TroopMovementEvent,
  troops: TroopAmounts,
  loot?: ResourceBundle,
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
    loot,
  });
};

export const returnTroopsOnArrival = (
  database: DbFacade,
  createEvents: CreateEvents,
  event: TroopMovementEvent,
) => {
  createReturnMovement(database, createEvents, event, event.troops);

  return {
    affectedVillageIds: [event.villageId],
    affectedTileIds: [event.originTileId, event.targetTileId],
  };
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

export const validateFriendlyMovement = (
  database: DbFacade,
  event: EventCreationArgs<
    'troopMovementReinforcements' | 'troopMovementRelocation'
  >,
): string[] => {
  const target = database.selectObject({
    sql: selectFriendlyMovementTargetQuery,
    bind: {
      $target_tile_id: event.targetTileId,
      $village_id: event.villageId,
      $player_id: PLAYER_ID,
    },
    schema: troopTargetRowSchema,
  });

  if (!target) {
    return ['Target tile does not exist'];
  }

  if (target.owning_village_id === null) {
    return [
      'Reinforcements and relocations can only be sent to your own villages or oases',
    ];
  }

  const errors: string[] = [];
  if (event.targetTileId === target.current_village_tile_id) {
    errors.push('Target tile cannot be the current village');
  }

  if (!target.is_player_target) {
    errors.push('Target tile must belong to you');
  }

  if (
    event.type === 'troopMovementRelocation' &&
    target.tile_type === 'oasis'
  ) {
    errors.push('Troops can not be relocated to oasis');
  }

  return errors.length > 0 ? errors : validateTroopDeparture(database, event);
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

  const { mapSize } = getServer(database).configuration;
  const { effects, heroSpeed } = database.selectObject({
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
