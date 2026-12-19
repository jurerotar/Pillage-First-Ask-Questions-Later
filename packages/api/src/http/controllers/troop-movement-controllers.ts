import { z } from 'zod';
import {
  tileTroopMovementDtoSchema,
  troopMovementItemDtoSchema,
  troopMovementStatsItemDtoSchema,
} from '@pillage-first/types/dtos/troop-movement';
import type { TroopMovementEvent } from '@pillage-first/types/models/game-event';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import {
  integerVillageIdSchema,
  nullableVillageIdSchema,
} from '@pillage-first/types/models/village';
import { calculateComputedEffect } from '@pillage-first/utils/game/calculate-computed-effect';
import { isOffensiveTroopMovementType } from '@pillage-first/utils/guards/event';
import { selectAllRelevantEffectsByIdQuery } from '../../queries/effect-queries';
import {
  deleteEventByIdQuery,
  selectEventByIdQuery,
  selectTileTroopMovementsQuery,
  selectTroopMovementStatsByTileIdQuery,
  selectTroopMovementsByTileIdQuery,
} from '../../queries/event-queries';
import {
  selectPlayerVillageIdByTileIdQuery,
  selectVillageIdByTileIdQuery,
} from '../../queries/village-queries';
import { createEvents } from '../../utils/create-event';
import { apiEffectsJsonSchema } from '../../utils/zod/effect-schemas';
import {
  baseEventRowSchema,
  mapEventRowToTypedEvent,
} from '../../utils/zod/event-schemas';
import { createController } from '../controller';
import { getEventResolver } from '../events/resolver-registry';
import { triggerKick } from '../events/scheduler/scheduler-signal';
import {
  mapTroopMovementRowToDto,
  mapTroopMovementStatsRowToDto,
} from './mappers/troop-movement-mapper';
import {
  getTileTroopMovementsRowSchema,
  getVillageTroopMovementStatsRowSchema,
  getVillageTroopMovementsRowSchema,
  troopMovementValidationBodySchema,
} from './schemas/troop-movement-schemas';

export const validateTroopMovement = createController(
  '/troop-movements/validate',
  'post',
  {
    summary: 'Validate troop movement',
    requestBody: troopMovementValidationBodySchema,
    response: z.strictObject({
      errors: z.array(z.string()),
    }),
  },
)(({ database, body }) => {
  const villageId = database.selectValue({
    sql: selectVillageIdByTileIdQuery,
    bind: {
      $tile_id: body.originTileId,
    },
    schema: nullableVillageIdSchema,
  });

  if (villageId == null) {
    return { errors: ['Origin village does not exist'] };
  }

  const rules = getEventResolver(body.type).create(database, {
    ...body,
    villageId,
  });

  return { errors: rules.validate(Date.now()) };
});

export const getTileTroopMovements = createController(
  '/tiles/:tileId/movements',
  {
    summary: 'Get active player-visible troop movements involving a tile',
    requestParams: {
      path: z.strictObject({ tileId: z.coerce.number().pipe(tileIdSchema) }),
    },
    response: z.array(tileTroopMovementDtoSchema),
  },
)(({ database, context: { playerId }, path: { tileId } }) => {
  return database.selectObjects({
    sql: selectTileTroopMovementsQuery,
    bind: { $tile_id: tileId, $player_id: playerId, $now: Date.now() },
    schema: getTileTroopMovementsRowSchema,
  });
});

export const getVillageTroopMovements = createController(
  '/tiles/:tileId/troop-movements',
  {
    summary: 'Get tile troop movements',
    requestParams: {
      path: z.strictObject({
        tileId: z.coerce.number().pipe(tileIdSchema),
      }),
    },
    response: z.array(troopMovementItemDtoSchema),
  },
)(({ database, context: { playerId }, path: { tileId } }) => {
  const rows = database.selectObjects({
    sql: selectTroopMovementsByTileIdQuery,
    bind: {
      $tile_id: tileId,
    },
    schema: getVillageTroopMovementsRowSchema,
  });

  const hasIncomingAttacks = rows.some(
    (row) =>
      row.target_tile_id === tileId &&
      row.player_id !== playerId &&
      isOffensiveTroopMovementType(row.type),
  );

  let revealLimit = 0;

  if (hasIncomingAttacks) {
    const villageId = database.selectValue({
      sql: selectPlayerVillageIdByTileIdQuery,
      bind: { $tile_id: tileId, $player_id: playerId },
      schema: integerVillageIdSchema,
    })!;

    const effectId = 'revealedIncomingTroopsAmount';

    const effects = database.selectValue({
      sql: selectAllRelevantEffectsByIdQuery,
      bind: { $village_id: villageId, $effect_id: effectId },
      schema: apiEffectsJsonSchema,
    })!;

    if (effects.length > 0) {
      revealLimit = calculateComputedEffect(effectId, effects, tileId).total;
    }
  }

  return rows.map((row) =>
    mapTroopMovementRowToDto(
      row,
      playerId,
      row.target_tile_id === tileId ? revealLimit : 0,
    ),
  );
});

export const getVillageTroopMovementStats = createController(
  '/tiles/:tileId/troop-movements/stats',
  {
    summary: 'Get tile troop movement stats',
    requestParams: {
      path: z.strictObject({
        tileId: z.coerce.number().pipe(tileIdSchema),
      }),
    },
    response: z.array(troopMovementStatsItemDtoSchema),
  },
)(({ database, path: { tileId } }) => {
  const rows = database.selectObjects({
    sql: selectTroopMovementStatsByTileIdQuery,
    bind: {
      $tile_id: tileId,
    },
    schema: getVillageTroopMovementStatsRowSchema,
  });

  return rows.map(mapTroopMovementStatsRowToDto);
});

export const cancelTroopMovement = createController(
  '/troop-movements/:eventId',
  'delete',
  {
    summary: 'Cancel troop movement',
    requestParams: {
      path: z.strictObject({
        eventId: z.coerce.number().int().positive(),
      }),
    },
  },
)(({ database, path: { eventId } }) => {
  database.transaction((db) => {
    const eventRow = db.selectObject({
      sql: selectEventByIdQuery,
      bind: { $event_id: eventId },
      schema: baseEventRowSchema,
    });

    if (!eventRow) {
      throw new Error('Movement event not found');
    }

    const movementEvent = mapEventRowToTypedEvent(
      eventRow,
    ) as TroopMovementEvent;

    if (movementEvent.type === 'troopMovementReturn') {
      throw new Error('Cannot cancel a return movement');
    }

    const { troops, targetTileId, originTileId, villageId, type } =
      movementEvent;

    const now = Date.now();
    const duration = now - movementEvent.startsAt;

    if (duration > 60_000) {
      throw new Error(
        'Movements can only be cancelled within 1 minute of dispatch',
      );
    }

    db.exec({
      sql: deleteEventByIdQuery,
      bind: { $event_id: eventId },
    });

    createEvents<'troopMovementReturn'>(db, {
      type: 'troopMovementReturn',
      villageId,
      troops,
      startsAt: now,
      duration,
      targetTileId: originTileId,
      originTileId: targetTileId,
      originalMovementType: type,
    });
  });

  triggerKick();
});
