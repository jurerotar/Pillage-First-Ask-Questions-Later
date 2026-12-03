import { z } from 'zod';
import { sortTroops } from '@pillage-first/game-assets/utils/troops';
import { getUnitsByTribeWithHero } from '@pillage-first/game-assets/utils/units';
import {
  type TroopMovementItemDto,
  troopMovementItemDtoSchema,
  troopMovementStatsItemDtoSchema,
} from '@pillage-first/types/dtos/troop-movement';
import { resourceBundleSchema } from '@pillage-first/types/models/resource';
import { type Troop, troopSchema } from '@pillage-first/types/models/troop';
import { isOffensiveTroopMovementType } from '@pillage-first/utils/guards/event';
import type {
  getVillageTroopMovementStatsRowSchema,
  getVillageTroopMovementsRowSchema,
} from '../schemas/troop-movement-schemas';

const troopMovementMetaSchema = z.object({
  troops: z.array(troopSchema),
  loot: resourceBundleSchema
    .refine((amounts) => amounts.every((amount) => amount >= 0))
    .optional(),
});

export const mapTroopMovementRowToDto = (
  row: z.infer<typeof getVillageTroopMovementsRowSchema>,
  playerId: number,
  revealLimit = 0,
) => {
  const isAdventure = row.type === 'troopMovementAdventure';
  const { troops, loot } = troopMovementMetaSchema.parse(JSON.parse(row.meta));

  let displayTroops: TroopMovementItemDto['troops'];
  if (row.player_id !== playerId && isOffensiveTroopMovementType(row.type)) {
    let total = 0;
    const presentUnitIds = new Set<Troop['unitId']>();

    if (revealLimit > 0) {
      for (const { unitId, amount } of troops) {
        total += amount;
        presentUnitIds.add(unitId);
      }
    }

    const revealUnitTypes = revealLimit > 0 && total <= revealLimit;

    displayTroops = getUnitsByTribeWithHero(row.player_tribe).map(({ id }) => ({
      unitId: id,
      amount: revealUnitTypes && !presentUnitIds.has(id) ? 0 : '?',
    }));
  } else {
    displayTroops = sortTroops(row.player_tribe, troops);
  }

  return troopMovementItemDtoSchema.parse({
    id: row.id,
    type: row.type,
    originatingVillageId: row.originating_village_id,
    originatingVillageName: row.originating_village_name,
    originatingTileId: row.originating_tile_id,
    playerName: row.player_name,
    playerId: row.player_id,
    playerTribe: row.player_tribe,
    startsAt: row.starts_at,
    resolvesAt: row.resolves_at,
    ...(row.type === 'troopMovementReturn' && row.player_id === playerId && loot
      ? { loot }
      : {}),
    troops: displayTroops,
    ...(isAdventure
      ? {}
      : {
          targetVillageId: row.target_village_id,
          targetVillageName: row.target_village_name,
          targetTileId: row.target_tile_id,
        }),
  });
};

export const mapTroopMovementStatsRowToDto = (
  row: z.infer<typeof getVillageTroopMovementStatsRowSchema>,
) =>
  troopMovementStatsItemDtoSchema.parse({
    type: row.movement_type,
    count: row.count,
    earliestResolvesAt: row.earliest_resolves_at,
  });
