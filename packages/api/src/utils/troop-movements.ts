import { z } from 'zod';
import { calculateTotalCarryCapacity } from '@pillage-first/game-assets/utils/troops';
import type {
  GameEvent,
  TroopMovementEventType,
} from '@pillage-first/types/models/game-event';
import { heroSchema } from '@pillage-first/types/models/hero';
import type { ResourceBundle } from '@pillage-first/types/models/resource';
import type { UnitId } from '@pillage-first/types/models/unit';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  calculateLootableCarryCapacity,
  distributeLoot,
} from '@pillage-first/utils/game/combat';
import { calculateTravelDuration } from '@pillage-first/utils/game/troop-movement-duration';
import type { EventCreationArgs } from '../http/events/resolver';
import { selectTroopTravelDurationInputsQuery } from '../queries/effect-queries';
import { selectCombatParticipantsQuery } from '../queries/troop-movement-queries';
import { type CreateNewBattleReport, insertBattleReport } from './report';
import { subtractResourceSiteResourcesAt } from './resource-site';
import { removeTroops, validateTroopMovement } from './troops';
import { getVillageTileId } from './village';
import { combatParticipantRowSchema } from './zod/battle-schemas';
import { apiEffectsJsonSchema } from './zod/effect-schemas';
import { coercedBooleanSchema, numberSchema } from './zod/primitive-schemas';

type BattleReportParticipant = CreateNewBattleReport['attacker'];
type BattleReportParticipantRole = 'attacker' | 'defender' | 'reinforcement';

const emptyLoot = (): ResourceBundle => {
  return [0, 0, 0, 0];
};

const stealResourcesFromTarget = (
  database: DbFacade,
  targetVillageId: number | null,
  targetTileId: number,
  timestamp: number,
  carryCapacity: number,
  crannyCapacity: number,
): ResourceBundle => {
  if (carryCapacity <= 0) {
    return emptyLoot();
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

const getBattleReportParticipants = (
  database: DbFacade,
  {
    originTileId,
    targetTileId,
    troops,
  }: GameEvent<'troopMovementAttack'> | GameEvent<'troopMovementRaid'>,
) => {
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

  const participantsByRoleAndTileId = new Map<
    `${BattleReportParticipantRole}:${number}`,
    BattleReportParticipant
  >();

  for (const row of rows) {
    const key = `${row.role}:${row.tile_id}` as const;
    let participant = participantsByRoleAndTileId.get(key);

    if (!participant) {
      participant = {
        hero: null,
        tileId: row.tile_id,
        playerId: row.player_id,
        units: [],
      };

      participantsByRoleAndTileId.set(key, participant);
    }

    if (row.unit_id !== null && row.amount !== null) {
      participant.units.push({
        unitId: row.unit_id,
        amountBefore: row.amount,
        amountAfter: row.amount,
        amountHospitalized: 0,
        amountImprisoned: 0,
        amountBandaged: 0,
        amountConsumed: 0,
      });
    }
  }

  const reinforcements: BattleReportParticipant[] = [];

  for (const [key, reinforcement] of participantsByRoleAndTileId) {
    if (key.startsWith('reinforcement:')) {
      reinforcements.push(reinforcement);
    }
  }

  return {
    attacker: participantsByRoleAndTileId.get(`attacker:${originTileId}`)!,
    defender: participantsByRoleAndTileId.get(`defender:${targetTileId}`)!,
    reinforcements,
  };
};

const insertNoCombatBattleReport = (
  database: DbFacade,
  args: GameEvent<'troopMovementAttack'> | GameEvent<'troopMovementRaid'>,
  loot: ResourceBundle,
) => {
  const { villageId, resolvesAt, originTileId, targetTileId } = args;
  const { attacker, defender, reinforcements } = getBattleReportParticipants(
    database,
    args,
  );

  insertBattleReport(database, {
    villageId,
    timestamp: resolvesAt,
    outcome: 'attackerNoLoss',
    originTileId,
    targetTileId,
    isRaid: args.type === 'troopMovementRaid',
    loot,
    attackerPoints: 0,
    defenderPoints: 0,
    loyaltyBefore: null,
    loyaltyAfter: null,
    conquest: null,
    villageDestroyed: false,
    trapsDestroyed: 0,
    rescuedUnits: [],
    capturedAnimals: [],
    stolenItems: [],
    siegeResults: [],
    attacker,
    defender,
    reinforcements,
  });
};

export const resolveNoCombatOffensiveMovement = (
  database: DbFacade,
  args: GameEvent<'troopMovementAttack'> | GameEvent<'troopMovementRaid'>,
  targetVillageId: number | null,
  crannyCapacity: number,
): ResourceBundle => {
  const { resolvesAt, targetTileId, troops } = args;

  const loot = stealResourcesFromTarget(
    database,
    targetVillageId,
    targetTileId,
    resolvesAt,
    calculateTotalCarryCapacity(troops),
    crannyCapacity,
  );

  insertNoCombatBattleReport(database, args, loot);

  return loot;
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

const troopTravelDurationInputsRowSchema = z.strictObject({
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
    sql: selectTroopTravelDurationInputsQuery,
    bind: { $village_id: villageId },
    schema: troopTravelDurationInputsRowSchema,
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
