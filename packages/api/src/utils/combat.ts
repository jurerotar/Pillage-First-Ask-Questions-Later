import type {
  CombatInput,
  CombatParticipant,
} from '@pillage-first/types/models/combat';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import type { ResourceBundle } from '@pillage-first/types/models/resource';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  calculateLootableCarryCapacity,
  distributeLoot,
} from '@pillage-first/utils/game/combat';
import {
  selectCombatDefensesQuery,
  selectCombatHeroQuery,
  selectCombatParticipantsQuery,
} from '../queries/troop-movement-queries';
import { getHeroHealthStateAt } from './hero';
import { subtractResourceSiteResourcesAt } from './resource-site';
import {
  combatDefensesSchema,
  combatHeroRowSchema,
  combatParticipantRowSchema,
} from './zod/battle-schemas';

type OffensiveMovement =
  GameEvent<'troopMovementAttack'> | GameEvent<'troopMovementRaid'>;

type MovementParticipant = Omit<CombatParticipant, 'heroStats'> & {
  tileId: number;
  ownerId: number | null;
};

export const getCombatParticipants = (
  database: DbFacade,
  {
    originTileId,
    targetTileId,
    troops,
  }: Pick<OffensiveMovement, 'originTileId' | 'targetTileId' | 'troops'>,
) => {
  const rows = database.selectObjects({
    sql: selectCombatParticipantsQuery,
    bind: {
      $attackers: JSON.stringify(troops),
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

const getCombatDefenses = (database: DbFacade, tileId: number) => {
  return database.selectObject({
    sql: selectCombatDefensesQuery,
    bind: { $tile_id: tileId },
    schema: combatDefensesSchema,
  })!;
};

export const getScoutingInput = (
  database: DbFacade,
  event: GameEvent<'troopMovementScouting'>,
) => {
  const participants = getCombatParticipants(database, event);
  const { wallLevel } = getCombatDefenses(database, event.targetTileId);

  return { ...participants, wallLevel };
};

export const getCombatInput = (
  database: DbFacade,
  event: OffensiveMovement,
): CombatInput => {
  const { attacker, defender, reinforcements } = getCombatParticipants(
    database,
    event,
  );

  const defenses = getCombatDefenses(database, event.targetTileId);

  const heroOwners = new Set<number>();

  const toParticipant = (group: MovementParticipant): CombatParticipant => {
    const { ownerId, tribe, troops } = group;
    const heroStats = getCombatHeroStats(database, group, event.resolvesAt);

    if (heroStats && ownerId !== null) {
      if (heroOwners.has(ownerId)) {
        throw new Error('A player can have at most one participating hero');
      }

      heroOwners.add(ownerId);
    }

    return { tribe, troops, heroStats };
  };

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
  targetTileId: number,
  timestamp: number,
  carryCapacity: number,
  crannyCapacity: number,
): ResourceBundle => {
  if (carryCapacity <= 0) {
    return [0, 0, 0, 0];
  }

  return subtractResourceSiteResourcesAt(
    database,
    targetTileId,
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
};
