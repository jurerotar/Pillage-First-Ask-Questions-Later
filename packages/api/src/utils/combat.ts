import type {
  CombatInput,
  CombatParticipant,
} from '@pillage-first/types/models/combat';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import type { ResourceBundle } from '@pillage-first/types/models/resource';
import type { UnitId } from '@pillage-first/types/models/unit';
import { nullableVillageIdSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { calculateComputedEffect } from '@pillage-first/utils/game/calculate-computed-effect';
import {
  calculateLootableCarryCapacity,
  distributeLoot,
} from '@pillage-first/utils/game/combat';
import { selectAllRelevantEffectsByIdQuery } from '../queries/effect-queries';
import {
  selectCombatDefensesQuery,
  selectCombatHeroQuery,
  selectCombatParticipantsQuery,
} from '../queries/troop-movement-queries';
import { selectVillageIdByTileIdQuery } from '../queries/village-queries';
import { getHeroHealthStateAt } from './hero';
import { replenishOasisAnimals } from './oasis';
import { subtractResourceSiteResourcesAt } from './resource-site';
import { getVillageTileId } from './village';
import {
  combatDefensesSchema,
  combatHeroRowSchema,
  combatParticipantRowSchema,
} from './zod/battle-schemas';
import { apiEffectsJsonSchema } from './zod/effect-schemas';

type OffensiveMovement =
  | GameEvent<'troopMovementAttack'>
  | GameEvent<'troopMovementRaid'>;

export type MovementParticipant = Omit<CombatParticipant, 'heroStats'> & {
  tileId: number;
};

export const getCombatTarget = (
  database: DbFacade,
  { targetTileId, resolvesAt }: OffensiveMovement,
) => {
  replenishOasisAnimals(database, resolvesAt, targetTileId);

  let crannyCapacity = 0;

  const targetVillageId =
    database.selectValue({
      sql: selectVillageIdByTileIdQuery,
      bind: { $tile_id: targetTileId },
      schema: nullableVillageIdSchema,
    }) ?? null;

  if (targetVillageId !== null) {
    const effects = database.selectValue({
      sql: selectAllRelevantEffectsByIdQuery,
      bind: {
        $effect_id: 'crannyCapacity',
        $village_id: targetVillageId,
      },
      schema: apiEffectsJsonSchema,
    })!;

    if (effects.some(({ type }) => type === 'base')) {
      const { total } = calculateComputedEffect(
        'crannyCapacity',
        effects,
        targetTileId,
      );

      crannyCapacity = total;
    }
  }

  return { targetVillageId, crannyCapacity };
};

export const getCombatParticipants = (
  database: DbFacade,
  { originTileId, targetTileId, troops, resolvesAt }: OffensiveMovement,
) => {
  replenishOasisAnimals(database, resolvesAt, targetTileId);

  const amounts = new Map<UnitId, number>();

  for (const { unitId, amount } of troops) {
    amounts.set(unitId, (amounts.get(unitId) ?? 0) + amount);
  }

  const rows = database.selectObjects({
    sql: selectCombatParticipantsQuery,
    bind: {
      $attackers: JSON.stringify(
        Array.from(amounts, ([unitId, amount]) => ({ unitId, amount })),
      ),
      $origin_tile_id: originTileId,
      $target_tile_id: targetTileId,
    },
    schema: combatParticipantRowSchema,
  });

  const groups = new Map<
    'attacker' | 'defender' | number,
    MovementParticipant
  >();

  for (const row of rows) {
    const key = row.role === 'reinforcement' ? row.tile_id : row.role;
    let participant = groups.get(key);

    if (!participant) {
      participant = {
        tileId: row.tile_id,
        ownerId: row.player_id,
        homeVillageId: row.village_id,
        tribe: row.tribe,
        troops: [],
      };

      groups.set(key, participant);
    }

    if (row.unit_id !== null && row.amount !== null) {
      participant.troops.push({
        unitId: row.unit_id,
        amount: row.amount,
        smithyImprovementLevel: row.improvement,
      });
    }
  }

  const attacker = groups.get('attacker')!;
  const defender = groups.get('defender')!;

  groups.delete('attacker');
  groups.delete('defender');

  return { attacker, defender, reinforcements: [...groups.values()] };
};

const getCombatHeroStats = (
  database: DbFacade,
  { ownerId, troops }: MovementParticipant,
  timestamp: number,
): CombatParticipant['heroStats'] => {
  if (!troops.some(({ unitId, amount }) => unitId === 'HERO' && amount > 0)) {
    return null;
  }
  const hero = database.selectObject({
    sql: selectCombatHeroQuery,
    bind: { $player_id: ownerId },
    schema: combatHeroRowSchema,
  })!;

  const { id, ...stats } = hero;
  const { health } = getHeroHealthStateAt(database, id, timestamp);
  return { ...stats, health };
};

export const getCombatInput = (
  database: DbFacade,
  event: OffensiveMovement,
): CombatInput => {
  const { attacker, defender, reinforcements } = getCombatParticipants(
    database,
    event,
  );

  const defenses =
    defender.homeVillageId === null
      ? { wallLevel: 0, residenceLevel: 0, stonemasonLevel: 0 }
      : database.selectObject({
          sql: selectCombatDefensesQuery,
          bind: { $village_id: defender.homeVillageId },
          schema: combatDefensesSchema,
        })!;

  const toParticipant = (group: MovementParticipant): CombatParticipant => ({
    ownerId: group.ownerId,
    homeVillageId: group.homeVillageId,
    tribe: group.tribe,
    troops: group.troops,
    heroStats: getCombatHeroStats(database, group, event.resolvesAt),
  });

  // Active brewery celebrations and available traps are not tracked yet.
  return {
    combatMode: event.type === 'troopMovementRaid' ? 'raid' : 'attack',
    attacker: { ...toParticipant(attacker), village: { breweryLevel: 0 } },
    defender: {
      ...toParticipant(defender),
      village: { ...defenses, trapCount: 0 },
      reinforcements: reinforcements.map((group) => ({
        ...toParticipant(group),
        id: String(group.tileId),
      })),
    },
  };
};

export const stealResourcesFromTarget = (
  database: DbFacade,
  targetVillageId: number | null,
  targetTileId: number,
  timestamp: number,
  carryCapacity: number,
  crannyCapacity: number,
): ResourceBundle => {
  if (carryCapacity <= 0) {
    return [0, 0, 0, 0];
  }

  if (typeof targetVillageId === 'number') {
    return subtractResourceSiteResourcesAt(
      database,
      getVillageTileId(database, targetVillageId),
      timestamp,
      ({ currentWood, currentClay, currentIron, currentWheat }) => {
        const availableResources: ResourceBundle = [
          currentWood,
          currentClay,
          currentIron,
          currentWheat,
        ];

        return distributeLoot(
          availableResources,
          calculateLootableCarryCapacity(
            availableResources,
            carryCapacity,
            crannyCapacity,
          ),
        );
      },
    );
  }

  return subtractResourceSiteResourcesAt(
    database,
    targetTileId,
    timestamp,
    ({ currentWood, currentClay, currentIron, currentWheat }) =>
      distributeLoot(
        [currentWood, currentClay, currentIron, currentWheat],
        carryCapacity,
      ),
  );
};
