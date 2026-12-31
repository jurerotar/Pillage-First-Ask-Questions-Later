import { z } from 'zod';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { getVillageSize } from '@pillage-first/game-assets/utils/get-village-size';
import { nonEmptyTroopAmountsSchema } from '@pillage-first/types/models/troop';
import {
  type VillageSize,
  villageSchema,
} from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { getServer } from '../cache/server-cache';
import { createEvents } from './create-event';

const candidateSchema = z.strictObject({
  villageId: villageSchema.shape.id,
  originTileId: villageSchema.shape.tileId,
  ...villageSchema.shape.coordinates.shape,
  amount: z.number(),
});

type Candidate = z.infer<typeof candidateSchema>;

export const getNpcRaidCandidates = (database: DbFacade) => {
  const { mapSize } = getServer(database).configuration;
  const rows = database.selectObjects({
    sql: `
      SELECT v.id AS villageId, v.tile_id AS originTileId, t.x, t.y, SUM(tr.amount) AS amount
      FROM villages v
      JOIN tiles t ON t.id = v.tile_id
      JOIN troops tr ON tr.tile_id = v.tile_id AND tr.source_tile_id = v.tile_id
      WHERE v.player_id <> $player
        AND EXISTS (
          SELECT 1 FROM building_fields bf
          WHERE bf.village_id = v.id AND bf.level > 0
            AND bf.building_id = (SELECT id FROM building_ids WHERE building = 'RALLY_POINT')
        )
      GROUP BY v.id
    `,
    bind: { $player: PLAYER_ID },
    schema: candidateSchema,
  });

  const groups = new Map<VillageSize, Candidate[]>();
  for (const row of rows) {
    const size = getVillageSize(mapSize, row.x, row.y);
    const group = groups.get(size);

    if (group) {
      group.push(row);
    } else {
      groups.set(size, [row]);
    }
  }
  return groups;
};

export const sendNpcRaid = (
  database: DbFacade,
  { villageId, originTileId }: Candidate,
  targetTileId: number,
) => {
  const target = database.selectValue({
    sql: 'SELECT id FROM villages WHERE tile_id = $tile AND player_id = $player',
    bind: { $tile: targetTileId, $player: PLAYER_ID },
    schema: villageSchema.shape.id,
  });

  if (!target) {
    throw new Error('Raid target must be a player village');
  }

  const troops = database.selectValue({
    sql: `
      SELECT json_group_object(u.unit, t.amount)
      FROM troops t JOIN unit_ids u ON u.id = t.unit_id
      WHERE t.tile_id = $tile AND t.source_tile_id = $tile
    `,
    bind: { $tile: originTileId },
    schema: z
      .string()
      .transform((value) => JSON.parse(value))
      .pipe(nonEmptyTroopAmountsSchema),
  })!;

  createEvents<'troopMovementRaid'>(database, {
    type: 'troopMovementRaid',
    villageId,
    originTileId,
    targetTileId,
    troops,
  });
};
