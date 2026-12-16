import type { z } from 'zod';
import { sortTroops } from '@pillage-first/game-assets/utils/troops';
import { getUnitsByTribeWithHero } from '@pillage-first/game-assets/utils/units';
import {
  type TroopMovementItemDto,
  troopMovementDisplayTroopsSchema,
  type troopMovementStatsItemDtoSchema,
} from '@pillage-first/types/dtos/troop-movement';
import type { Troop } from '@pillage-first/types/models/troop';
import { isOffensiveTroopMovementType } from '@pillage-first/utils/guards/event';
import type {
  getVillageTroopMovementStatsRowSchema,
  getVillageTroopMovementsRowSchema,
} from '../schemas/troop-movement-schemas';

export const mapTroopMovementRowToDto = (
  row: z.infer<typeof getVillageTroopMovementsRowSchema>,
  playerId: number,
  revealLimit = 0,
): TroopMovementItemDto => {
  const { troops, loot } = row.meta;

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
    displayTroops = troopMovementDisplayTroopsSchema.parse(
      sortTroops(row.player_tribe, troops),
    );
  }

  const base = {
    id: row.id,
    category: row.category,
    originatingVillageId: row.originating_village_id,
    originatingVillageName: row.originating_village_name,
    originatingTileId: row.originating_tile_id,
    playerName: row.player_name,
    playerId: row.player_id,
    playerTribe: row.player_tribe,
    startsAt: row.starts_at,
    resolvesAt: row.resolves_at,
    troops: displayTroops,
  };

  if (row.type === 'troopMovementAdventure') {
    return { ...base, type: row.type };
  }

  const targeted = {
    ...base,
    targetVillageId: row.target_village_id,
    targetVillageName: row.target_village_name,
    targetTileId: row.target_tile_id,
  };

  if (
    row.type === 'troopMovementReturn' &&
    row.player_id === playerId &&
    loot
  ) {
    return { ...targeted, type: row.type, loot };
  }

  return { ...targeted, type: row.type };
};

export const mapTroopMovementStatsRowToDto = (
  row: z.infer<typeof getVillageTroopMovementStatsRowSchema>,
): z.infer<typeof troopMovementStatsItemDtoSchema> => ({
  type: row.movement_type,
  count: row.count,
  earliestResolvesAt: row.earliest_resolves_at,
});
