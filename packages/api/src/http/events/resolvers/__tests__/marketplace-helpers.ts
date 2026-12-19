import { z } from 'zod';
import type { prepareTestDatabase } from '@pillage-first/api/testing';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { resourcesSchema } from '@pillage-first/types/models/resource';

export const NOW = 1_000_000;

export const getVillageResources = (
  database: Awaited<ReturnType<typeof prepareTestDatabase>>,
  tileId: number,
) =>
  database.selectObject({
    sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
    bind: { $tile_id: tileId },
    schema: resourcesSchema,
  })!;

export const insertEvent = (
  database: Awaited<ReturnType<typeof prepareTestDatabase>>,
  event: GameEvent<'resourceTransfer' | 'tradeRoute'>,
) =>
  database.selectValue({
    sql: `
      INSERT INTO events (type, starts_at, duration, village_id, meta)
      VALUES ($type, $starts_at, $duration, $village_id, $meta)
      RETURNING id;
    `,
    bind: {
      $type: event.type,
      $starts_at: event.startsAt,
      $duration: event.duration,
      $village_id: event.villageId,
      $meta: JSON.stringify(
        event.type === 'resourceTransfer'
          ? {
              targetVillageId: event.targetVillageId,
              originTileId: event.originTileId,
              targetTileId: event.targetTileId,
              resources: event.resources,
              merchantAmount: event.merchantAmount,
              repeatRemaining: event.repeatRemaining,
              repeatResources: event.repeatResources,
            }
          : { tradeRouteId: event.tradeRouteId },
      ),
    },
    schema: z.number(),
  })!;
