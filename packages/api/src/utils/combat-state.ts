import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { calculateTotalUnitWheatConsumption } from '@pillage-first/game-assets/utils/troops';
import type {
  CombatInput,
  CombatParticipant,
  CombatResult,
} from '@pillage-first/types/models/combat';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import type { ResourceBundle } from '@pillage-first/types/models/resource';
import type { TroopAmounts } from '@pillage-first/types/models/troop';
import type { UnitId } from '@pillage-first/types/models/unit';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  calculateBattleUnitCasualties,
  calculateLootableCarryCapacity,
  distributeLoot,
  getSurvivorsAndCasualties,
} from '@pillage-first/utils/game/combat';
import {
  deleteEliminatedDefendersQuery,
  selectCombatDefensesQuery,
  selectCombatHeroQuery,
  selectCombatParticipantsQuery,
  updateSurvivingDefendersQuery,
} from '../queries/troop-movement-queries';
import type { resolveCombatWithDefence } from './combat-engine';
import {
  applyHeroBattleOutcome,
  type BattleHeroState,
  resolveHeroHealthState,
} from './hero';
import { assessBattleQuestCompletion } from './quests';
import { removeTroopWheatConsumption } from './reinforcements';
import { subtractResourceSiteResourcesAt } from './resource-site';
import { hospitalizeBattleCasualties } from './troops';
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

const getCombatDefenses = (database: DbFacade, event: OffensiveMovement) => {
  if (event.type === 'troopMovementOasisOccupation') {
    return {
      wallLevel: 0,
      residenceLevel: 0,
      stonemasonLevel: 0,
      trapCount: 0,
    };
  }

  return database.selectObject({
    sql: selectCombatDefensesQuery,
    bind: { $tile_id: event.targetTileId },
    schema: combatDefensesSchema,
  })!;
};

export const getCombatContext = (
  database: DbFacade,
  event: OffensiveMovement,
  defenses = getCombatDefenses(database, event),
) => {
  const participants = getCombatParticipants(database, event);
  const { attacker, defender, reinforcements } = participants;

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

  // Active brewery celebrations are not tracked yet.
  const input: CombatInput = {
    combatMode: event.type === 'troopMovementRaid' ? 'raid' : 'attack',
    attacker: { ...toParticipant(attacker), village: { breweryLevel: 0 } },
    defender: {
      ...toParticipant(defender),
      village: defenses,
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

const recordEnemyCasualties = (
  database: DbFacade,
  enemies: {
    playerId: number | null;
    units: CombatResult['defender']['units'];
  }[],
  timestamp: number,
  share = 1,
) => {
  const amounts: TroopAmounts = {};

  for (const { playerId, units } of enemies) {
    if (playerId === PLAYER_ID) {
      continue;
    }

    for (const unit of units) {
      const losses = Math.round(calculateBattleUnitCasualties(unit) * share);

      if (losses > 0) {
        amounts[unit.unitId] = (amounts[unit.unitId] ?? 0) + losses;
      }
    }
  }

  if (Object.keys(amounts).length === 0) {
    return;
  }

  const casualties = JSON.stringify(amounts);

  database.exec({
    sql: `
      INSERT INTO enemy_casualty_totals (player_id, unit_id, amount)
      SELECT $player_id, u.id, a.value
      FROM json_each($amounts) a
      JOIN unit_ids u ON u.unit = a.key
      WHERE a.value > 0
      ON CONFLICT (player_id, unit_id) DO UPDATE
      SET amount = enemy_casualty_totals.amount + excluded.amount
    `,
    bind: { $player_id: PLAYER_ID, $amounts: casualties },
  });

  assessBattleQuestCompletion(database, timestamp, PLAYER_ID, casualties);
};

export const applyCombatOutcome = (
  database: DbFacade,
  { targetTileId, resolvesAt }: OffensiveMovement,
  { participants, heroes }: ReturnType<typeof getCombatContext>,
  {
    battle: { attacker, defender },
    defenceStrengths,
  }: ReturnType<typeof resolveCombatWithDefence>,
  target: 'oasis' | 'village',
) => {
  let villageUpkeep = 0;
  const eliminated: { sourceTileId: number; unitId: UnitId }[] = [];
  const reduced: { sourceTileId: number; unitId: UnitId; amount: number }[] =
    [];

  const applyParticipant = (
    role: 'attacker' | 'defender' | 'reinforcement',
    { tileId, ownerId }: MovementParticipant,
    { units, hero }: CombatResult['attacker'],
  ) => {
    const { survivors, casualties } = getSurvivorsAndCasualties(units);

    if (ownerId !== null && Object.keys(casualties).length > 0) {
      hospitalizeBattleCasualties(database, tileId, units, resolvesAt);
    }

    if (role !== 'attacker') {
      for (const { unitId, amountBefore, amountAfter } of units) {
        if (amountAfter === 0) {
          eliminated.push({ sourceTileId: tileId, unitId });
        } else if (amountAfter < amountBefore) {
          reduced.push({ sourceTileId: tileId, unitId, amount: amountAfter });
        }
      }
    }

    // Only reinforcements stationed in a village eat at the destination.
    const upkeep = calculateTotalUnitWheatConsumption(casualties);

    if (role !== 'attacker' && target === 'village') {
      villageUpkeep += upkeep;
    } else if (role !== 'defender' && upkeep > 0) {
      removeTroopWheatConsumption(database, tileId, upkeep, resolvesAt);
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

  if (eliminated.length > 0) {
    database.exec({
      sql: deleteEliminatedDefendersQuery,
      bind: {
        $target: targetTileId,
        $troops: JSON.stringify(eliminated),
      },
    });
  }

  if (reduced.length > 0) {
    database.exec({
      sql: updateSurvivingDefendersQuery,
      bind: {
        $target: targetTileId,
        $troops: JSON.stringify(reduced),
      },
    });
  }

  if (villageUpkeep > 0) {
    removeTroopWheatConsumption(
      database,
      targetTileId,
      villageUpkeep,
      resolvesAt,
    );
  }

  const defenders = [defendingParty.report, ...reinforcements];

  if (participants.attacker.ownerId === PLAYER_ID) {
    recordEnemyCasualties(database, defenders, resolvesAt);
  } else {
    let playerStrength = 0;
    let totalStrength = 0;

    for (const [index, group] of defenders.entries()) {
      totalStrength += defenceStrengths[index];

      if (group.playerId === PLAYER_ID) {
        playerStrength += defenceStrengths[index];
      }
    }

    if (playerStrength > 0) {
      recordEnemyCasualties(
        database,
        [attackingParty.report],
        resolvesAt,
        playerStrength / totalStrength,
      );
    }
  }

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
