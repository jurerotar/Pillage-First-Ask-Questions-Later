import { calculateTotalUnitWheatConsumption } from '@pillage-first/game-assets/utils/troops';
import type {
  CombatInput,
  CombatParticipant,
  CombatResult,
} from '@pillage-first/types/models/combat';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import type { ResourceBundle } from '@pillage-first/types/models/resource';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  calculateLootableCarryCapacity,
  distributeLoot,
  getSurvivorsAndCasualties,
} from '@pillage-first/utils/game/combat';
import {
  selectCombatDefensesQuery,
  selectCombatHeroQuery,
  selectCombatParticipantsQuery,
} from '../queries/troop-movement-queries';
import {
  applyHeroBattleOutcome,
  type BattleHeroState,
  resolveHeroHealthState,
} from './hero';
import { removeTroopWheatConsumption } from './reinforcements';
import { subtractResourceSiteResourcesAt } from './resource-site';
import { removeTroops } from './troops';
import {
  combatDefensesSchema,
  combatHeroRowSchema,
  combatParticipantRowSchema,
} from './zod/battle-schemas';

type OffensiveMovement =
  | GameEvent<'troopMovementAttack'>
  | GameEvent<'troopMovementRaid'>
  | GameEvent<'troopMovementOasisOccupation'>;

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

const getCombatHero = (
  database: DbFacade,
  { ownerId, troops }: MovementParticipant,
  timestamp: number,
) => {
  if (!troops.some(({ unitId, amount }) => unitId === 'HERO' && amount > 0)) {
    return null;
  }
  const hero = database.selectObject({
    sql: selectCombatHeroQuery,
    bind: { $player_id: ownerId },
    schema: combatHeroRowSchema,
  })!;

  const {
    id,
    health,
    nextHealthRegenerationAt,
    healthRegeneration,
    speed,
    ...stats
  } = hero;
  const state = resolveHeroHealthState(
    { health, nextHealthRegenerationAt, healthRegeneration, speed },
    timestamp,
  );

  return {
    stats: { ...stats, health: state.health },
    state: {
      heroId: id,
      interval: state.interval,
      nextHealthRegenerationAt: state.nextHealthRegenerationAt,
    },
  };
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

export const getCombatContext = (
  database: DbFacade,
  event: OffensiveMovement,
) => {
  const participants = getCombatParticipants(database, event);
  const { attacker, defender, reinforcements } = participants;
  const defenses = getCombatDefenses(database, event.targetTileId);

  const heroes = new Map<number, BattleHeroState>();

  const toParticipant = (group: MovementParticipant): CombatParticipant => {
    const { ownerId, tribe, troops } = group;
    const hero = getCombatHero(database, group, event.resolvesAt);

    if (hero && ownerId !== null) {
      if (heroes.has(ownerId)) {
        throw new Error('A player can have at most one participating hero');
      }

      heroes.set(ownerId, hero.state);
    }

    return { tribe, troops, heroStats: hero?.stats ?? null };
  };

  // Active brewery celebrations and available traps are not tracked yet.
  const input: CombatInput = {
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

  return { input, participants, heroes };
};

export const getLossOutcome = (units: CombatResult['attacker']['units']) => {
  if (
    !units.some(({ amountBefore, amountAfter }) => amountAfter < amountBefore)
  ) {
    return 'NoLoss';
  }

  return units.some(({ amountAfter }) => amountAfter > 0)
    ? 'SomeLoss'
    : 'FullLoss';
};

export const applyCombatOutcome = (
  database: DbFacade,
  { targetTileId, resolvesAt }: OffensiveMovement,
  { participants, heroes }: ReturnType<typeof getCombatContext>,
  { attacker, defender }: CombatResult,
  target: 'oasis' | 'village',
) => {
  const applyParticipant = (
    role: 'attacker' | 'defender' | 'reinforcement',
    { tileId, ownerId }: MovementParticipant,
    { units, hero }: CombatResult['attacker'],
  ) => {
    const { survivors, casualties } = getSurvivorsAndCasualties(units);

    if (role !== 'attacker') {
      removeTroops(database, targetTileId, tileId, casualties);
    }

    // Only reinforcements stationed in a village eat at the destination.
    const upkeep = calculateTotalUnitWheatConsumption(casualties);
    const upkeepTileId =
      role === 'reinforcement' && target === 'village' ? targetTileId : tileId;

    if (upkeep > 0 && !(role === 'defender' && target === 'oasis')) {
      removeTroopWheatConsumption(database, upkeepTileId, upkeep, resolvesAt);
    }

    const report = {
      playerId: ownerId,
      tileId,
      units,
      hero:
        hero && ownerId !== null
          ? applyHeroBattleOutcome(
              database,
              ownerId,
              heroes.get(ownerId)!,
              hero,
              resolvesAt,
            )
          : null,
    };

    return { survivors, report };
  };

  const attackingParty = applyParticipant(
    'attacker',
    participants.attacker,
    attacker,
  );
  const defendingParty = applyParticipant(
    'defender',
    participants.defender,
    defender,
  );
  const reinforcements = defender.reinforcements.map(
    (group, index) =>
      applyParticipant(
        'reinforcement',
        participants.reinforcements[index],
        group,
      ).report,
  );

  return {
    survivors: attackingParty.survivors,
    attacker: attackingParty.report,
    defender: defendingParty.report,
    reinforcements,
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
