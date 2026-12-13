import { z } from 'zod';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { calculateTotalUnitWheatConsumption } from '@pillage-first/game-assets/utils/troops';
import {
  type CombatResult,
  type CombatTroop,
  combatHeroStatsSchema,
} from '@pillage-first/types/models/combat';
import type {
  GameEvent,
  TroopMovementEventType,
} from '@pillage-first/types/models/game-event';
import { heroSchema } from '@pillage-first/types/models/hero';
import type { ResourceBundle } from '@pillage-first/types/models/resource';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { type Tribe, tribeSchema } from '@pillage-first/types/models/tribe';
import { type UnitId, unitIdSchema } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { calculateComputedEffect } from '@pillage-first/utils/game/calculate-computed-effect';
import {
  calculateLootableCarryCapacity,
  distributeLoot,
} from '@pillage-first/utils/game/combat';
import { calculateTravelDuration } from '@pillage-first/utils/game/troop-movement-duration';
import { resolveCombat } from '../combat-engine';
import type { CreateEvents, EventCreationArgs } from '../http/events/resolver';
import { applyBuildingLevelChange } from '../http/events/resolvers/building-level-change-resolver';
import {
  selectAllRelevantEffectsByIdQuery,
  selectTravelContextQuery,
  updateWheatProductionByTroopsAndTileIdEffectQuery,
} from '../queries/effect-queries';
import {
  selectBattleReportParticipantsByTargetTileIdQuery,
  selectCombatDefensesQuery,
  selectCombatHeroQuery,
} from '../queries/troop-movement-queries';
import {
  getHeroHealthStateAt,
  getNextHeroHealthRegenerationAt,
  onHeroDeath,
} from './hero';
import { type CreateNewBattleReport, insertBattleReport } from './report';
import {
  subtractResourceSiteResourcesAt,
  updateResourceSiteResourcesAt,
} from './resource-site';
import { removeTroops, validateTroopMovement } from './troops';
import { apiEffectsJsonSchema } from './zod/effect-schemas';
import { coercedBooleanSchema, numberSchema } from './zod/primitive-schemas';

const battleReportParticipantRowSchema = z.strictObject({
  tribe: tribeSchema,
  village_id: numberSchema.nullable(),
  troop_id: numberSchema.nullable(),
  improvement: numberSchema,
  role: z.enum(['attacker', 'defender', 'reinforcement']),
  tile_id: tileIdSchema,
  player_id: villageSchema.shape.playerId.nullable(),
  unit_id: unitIdSchema.nullable(),
  amount: numberSchema.nullable(),
});

const stealResourcesFromTarget = (
  database: DbFacade,
  targetVillageId: number | null,
  targetTileId: number,
  timestamp: number,
  carryCapacity: number,
): ResourceBundle => {
  if (carryCapacity <= 0) {
    return [0, 0, 0, 0];
  }

  if (targetVillageId !== null) {
    const effects = database.selectValue({
      sql: selectAllRelevantEffectsByIdQuery,
      bind: { $effect_id: 'crannyCapacity', $village_id: targetVillageId },
      schema: apiEffectsJsonSchema,
    })!;
    const crannyCapacity = effects.some(({ type }) => type === 'base')
      ? calculateComputedEffect('crannyCapacity', effects, targetTileId).total
      : 0;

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

type OffensiveEvent =
  | GameEvent<'troopMovementAttack'>
  | GameEvent<'troopMovementRaid'>;

type Contingent = {
  report: CreateNewBattleReport['attacker'];
  homeVillageId: number | null;
  tribe: Tribe;
  troops: CombatTroop[];
  troopIds: Map<UnitId, number>;
};

const loadContingents = (
  database: DbFacade,
  { originTileId, targetTileId, troops }: OffensiveEvent,
) => {
  const amounts = new Map<UnitId, number>();
  for (const { unitId, amount } of troops) {
    amounts.set(unitId, (amounts.get(unitId) ?? 0) + amount);
  }

  const rows = database.selectObjects({
    sql: selectBattleReportParticipantsByTargetTileIdQuery,
    bind: {
      $origin_tile_id: originTileId,
      $target_tile_id: targetTileId,
      $attackers: JSON.stringify(
        Array.from(amounts, ([unitId, amount]) => ({ unitId, amount })),
      ),
    },
    schema: battleReportParticipantRowSchema,
  });

  const groups = new Map<string, Contingent>();
  for (const row of rows) {
    const key = `${row.role}:${row.tile_id}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        report: {
          playerId: row.player_id,
          tileId: row.tile_id,
          units: [],
          hero: null,
        },
        homeVillageId: row.village_id,
        tribe: row.tribe,
        troops: [],
        troopIds: new Map(),
      };
      groups.set(key, group);
    }

    if (row.unit_id !== null && row.amount !== null) {
      group.troops.push({
        unitId: row.unit_id,
        amount: row.amount,
        smithyImprovementLevel: row.improvement,
      });
      if (row.troop_id !== null) {
        group.troopIds.set(row.unit_id, row.troop_id);
      }
    }
  }

  const attacker = groups.get(`attacker:${originTileId}`)!;
  const defender = groups.get(`defender:${targetTileId}`)!;
  const reinforcements = [...groups.values()].filter(
    (group) => group !== attacker && group !== defender,
  );
  return { attacker, defender, reinforcements };
};

const combatDefensesSchema = z.strictObject({
  wallLevel: numberSchema,
  residenceLevel: numberSchema,
  stonemasonLevel: numberSchema,
});

const combatHeroRowSchema = combatHeroStatsSchema
  .omit({ health: true })
  .extend({ id: numberSchema, mounted: coercedBooleanSchema });

const prepareParticipant = (
  database: DbFacade,
  group: Contingent,
  timestamp: number,
) => {
  const { report: participant, homeVillageId, tribe, troops } = group;
  const { playerId } = participant;
  const hero = troops.some(({ unitId }) => unitId === 'HERO')
    ? database.selectObject({
        sql: selectCombatHeroQuery,
        bind: { $player_id: playerId },
        schema: combatHeroRowSchema,
      })
    : null;
  const state = hero
    ? getHeroHealthStateAt(database, hero.id, timestamp)
    : null;
  const input = {
    ownerId: playerId,
    homeVillageId,
    tribe,
    troops,
    heroStats:
      hero && state
        ? { ...hero, health: state.health }
        : {
            health: 100,
            attackPower: 0,
            damageReduction: 0,
            experienceModifier: 0,
            natarianAttackBonus: 0,
            attackBonus: 0,
            defenceBonus: 0,
            mounted: false,
          },
  };

  const applyResult = (result: CombatResult['attacker']) => {
    participant.units = result.units;

    if (result.hero) {
      if (!hero || !state) {
        throw new Error('Missing combat hero');
      }
      const { healthAfter, experienceGained } = result.hero;
      participant.hero = { ...result.hero, heroId: hero.id };
      database.exec({
        sql: `
          UPDATE heroes
          SET health = $health,
              experience = experience + $xp,
              next_health_regeneration_at = $next
          WHERE id = $id;
        `,
        bind: {
          $health: healthAfter,
          $xp: experienceGained,
          $id: hero.id,
          $next: getNextHeroHealthRegenerationAt(
            healthAfter,
            state.nextHealthRegenerationAt,
            state.interval,
            timestamp,
          ),
        },
      });
      if (!healthAfter && playerId === PLAYER_ID) {
        onHeroDeath(database, timestamp);
      }
    }
  };
  return { input, applyResult };
};

export const resolveOffensiveMovement = (
  database: DbFacade,
  args: OffensiveEvent,
  createEvents: CreateEvents,
) => {
  const { villageId, resolvesAt, originTileId, targetTileId } = args;
  const { attacker, defender, reinforcements } = loadContingents(
    database,
    args,
  );
  const targetVillageId = defender.homeVillageId;
  const offense = prepareParticipant(database, attacker, resolvesAt);
  const defense = prepareParticipant(database, defender, resolvesAt);
  const allies = reinforcements.map((group) =>
    prepareParticipant(database, group, resolvesAt),
  );

  const village =
    targetVillageId === null
      ? { wallLevel: 0, residenceLevel: 0, stonemasonLevel: 0 }
      : database.selectObject({
          sql: selectCombatDefensesQuery,
          bind: { $village_id: targetVillageId },
          schema: combatDefensesSchema,
        })!;

  const isRaid = args.type === 'troopMovementRaid';
  const battle = resolveCombat({
    combatMode: isRaid ? 'raid' : 'attack',
    attacker: { ...offense.input, village: { breweryLevel: 0 } },
    defender: {
      ...defense.input,
      village: { ...village, trapCount: 0 },
      reinforcements: allies.map(({ input }, i) => ({
        ...input,
        id: String(reinforcements[i].report.tileId),
      })),
    },
  });

  offense.applyResult(battle.attacker);
  defense.applyResult(battle.defender);
  for (const [i, ally] of allies.entries()) {
    ally.applyResult(battle.defender.reinforcements[i]);
  }

  // Outgoing troops were removed at dispatch. Only stationed rows need writes.
  const depleted: number[] = [];
  const survivingRows: [number, number][] = [];
  const upkeepBySite = new Map<number, number>();
  for (const group of [attacker, defender, ...reinforcements]) {
    const losses = [];
    for (const { unitId, amountBefore, amountAfter } of group.report.units) {
      if (amountAfter === amountBefore) {
        continue;
      }
      losses.push({ unitId, amount: amountBefore - amountAfter });
      const id = group.troopIds.get(unitId);
      if (id !== undefined) {
        if (amountAfter === 0) {
          depleted.push(id);
        } else {
          survivingRows.push([id, amountAfter]);
        }
      }
    }

    const upkeep = calculateTotalUnitWheatConsumption(losses);
    if (upkeep > 0) {
      const site =
        group === attacker || targetVillageId === null
          ? group.report.tileId
          : targetTileId;
      upkeepBySite.set(site, (upkeepBySite.get(site) ?? 0) + upkeep);
    }
  }

  if (depleted.length) {
    database.exec({
      sql: 'DELETE FROM troops WHERE id IN (SELECT value FROM json_each($ids));',
      bind: { $ids: JSON.stringify(depleted) },
    });
  }
  if (survivingRows.length) {
    database.exec({
      sql: `
        UPDATE troops
        SET amount = json_extract(row.value, '$[1]')
        FROM jsonb_each($survivors) AS row
        WHERE troops.id = json_extract(row.value, '$[0]');
      `,
      bind: { $survivors: JSON.stringify(survivingRows) },
    });
  }

  for (const hit of battle.siegeResults) {
    if (
      targetVillageId !== null &&
      hit.fieldId === 40 &&
      hit.buildingId &&
      hit.levelBefore !== null &&
      hit.levelAfter !== null &&
      hit.levelBefore !== hit.levelAfter
    ) {
      applyBuildingLevelChange(database, {
        villageId: targetVillageId,
        buildingFieldId: hit.fieldId,
        buildingId: hit.buildingId,
        previousLevel: hit.levelBefore,
        level: hit.levelAfter,
        resolvesAt,
      });
    }
  }
  const survivors = attacker.report.units
    .filter((u) => u.amountAfter > 0)
    .map((u) => ({
      unitId: u.unitId,
      amount: u.amountAfter,
      tileId: originTileId,
      sourceTileId: originTileId,
    }));
  const { totalCarryCapacity, ...outcome } = battle.outcome;
  const loot = stealResourcesFromTarget(
    database,
    targetVillageId,
    targetTileId,
    resolvesAt,
    totalCarryCapacity,
  );

  // Loot already materialized target production at the pre-battle upkeep.
  for (const [site, upkeep] of upkeepBySite) {
    if (site !== targetTileId || totalCarryCapacity === 0) {
      updateResourceSiteResourcesAt(database, site, resolvesAt);
    }
    database.exec({
      sql: updateWheatProductionByTroopsAndTileIdEffectQuery,
      bind: { $tile_id: site, $increase_amount: -upkeep },
    });
  }

  insertBattleReport(database, {
    ...outcome,
    villageId,
    timestamp: resolvesAt,
    originTileId,
    targetTileId,
    isRaid,
    loot,
    outcome: !survivors.length
      ? 'attackerFullLoss'
      : attacker.report.units.some((u) => u.amountAfter < u.amountBefore)
        ? 'attackerSomeLoss'
        : 'attackerNoLoss',
    attackerPoints: battle.statistics.attacker.points,
    defenderPoints: battle.statistics.defender.points,
    siegeResults: battle.siegeResults,
    attacker: attacker.report,
    defender: defender.report,
    reinforcements: reinforcements.map((group) => group.report),
  });

  if (survivors.length) {
    createEvents<'troopMovementReturn'>(database, {
      villageId,
      troops: survivors,
      startsAt: resolvesAt,
      targetTileId: originTileId,
      originTileId: targetTileId,
      type: 'troopMovementReturn',
      originalMovementType: args.type,
      loot,
    });
  }

  const affectedVillageIds = [villageId];
  if (targetVillageId !== null && defender.report.playerId === PLAYER_ID) {
    affectedVillageIds.push(targetVillageId);
  }
  return { affectedVillageIds, affectedTileIds: [originTileId, targetTileId] };
};

export const getMovementDuration = (
  database: DbFacade,
  calculateDuration: () => number,
) => {
  const isInstantUnitTravelEnabled = database.selectValue({
    sql: 'SELECT is_instant_unit_travel_enabled FROM developer_settings',
    schema: coercedBooleanSchema,
  })!;

  if (isInstantUnitTravelEnabled) {
    return 0;
  }

  return calculateDuration();
};

const travelContextSchema = z.strictObject({
  effects: apiEffectsJsonSchema,
  mapSize: numberSchema,
  heroSpeed: heroSchema.shape.stats.shape.speed,
});

export const getTravelDuration = (
  database: DbFacade,
  event: EventCreationArgs<TroopMovementEventType>,
) => {
  const { villageId, targetTileId, originTileId, troops } = event;

  const { effects, mapSize, heroSpeed } = database.selectObject({
    sql: selectTravelContextQuery,
    bind: { $village_id: villageId },
    schema: travelContextSchema,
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

export const movementCreation = (
  database: DbFacade,
  event: EventCreationArgs<TroopMovementEventType>,
) => ({
  validate: (now: number) => {
    const errors = validateTroopMovement(database, event, now);

    if (errors.length > 0) {
      throw new Error(errors[0]);
    }
  },
  duration: () => {
    return getMovementDuration(database, () =>
      getTravelDuration(database, event),
    );
  },
  afterInsert: () => {
    removeTroops(database, event.troops);
  },
});
