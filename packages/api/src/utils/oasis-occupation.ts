import type { z } from 'zod';
import { calculateOasisLoyaltyReduction } from '@pillage-first/game-assets/utils/loyalty';
import type { CombatResult } from '@pillage-first/types/models/combat';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  selectOasisOccupationSlotsQuery,
  selectOasisOccupationTargetQuery,
} from '../queries/troop-movement-queries';
import { resolveCombatWithDefence } from './combat-engine';
import {
  applyCombatOutcome,
  getCombatContext,
  getLossOutcome,
} from './combat-state';
import { adjustLoyalty } from './loyalty';
import { applyOasisOccupation } from './oasis';
import { insertBattleReports } from './report';
import {
  oasisOccupationSlotsRowSchema,
  oasisOccupationTargetRowSchema,
} from './zod/troop-movement-schemas';

type OccupationEvent = GameEvent<'troopMovementOasisOccupation'>;

export const validateOccupationTarget = (
  database: DbFacade,
  {
    villageId,
    originTileId,
    targetTileId,
  }: Pick<OccupationEvent, 'villageId' | 'originTileId' | 'targetTileId'>,
) => {
  const target = database.selectObject({
    sql: selectOasisOccupationTargetQuery,
    bind: { $target_tile_id: targetTileId, $village_id: villageId },
    schema: oasisOccupationTargetRowSchema,
  });

  if (!target?.isOasis) {
    return {
      target: null,
      errors: [
        target ? 'Target must be an oasis' : 'Target tile does not exist',
      ],
    };
  }

  const errors: string[] = [];

  if (target.isOwnOasis) {
    errors.push('Oasis is already occupied by you');
  }

  if (target.originTileId !== originTileId) {
    errors.push('Origin must be the sending village');
  }

  if (!target.inRange) {
    errors.push('Oasis is out of range');
  }

  return { target, errors };
};

const getOccupationSlots = (
  database: DbFacade,
  villageId: number,
  ownerVillageId: number | null,
) => {
  const { occupiedOases, occupiedOasisSlots, ownerHoldings } =
    database.selectObject({
      sql: selectOasisOccupationSlotsQuery,
      bind: { $village_id: villageId, $owner_id: ownerVillageId },
      schema: oasisOccupationSlotsRowSchema,
    })!;

  return {
    hasFreeSlot: occupiedOases < (occupiedOasisSlots ?? 0),
    ownerHoldings,
  };
};

export const hasFreeOasisSlot = (database: DbFacade, villageId: number) =>
  getOccupationSlots(database, villageId, null).hasFreeSlot;

type OccupationTarget = z.infer<typeof oasisOccupationTargetRowSchema>;

const resolveConquest = (
  database: DbFacade,
  { villageId, targetTileId, resolvesAt }: OccupationEvent,
  target: OccupationTarget,
  { attacker, defender }: CombatResult,
) => {
  const unchanged = { loyaltyBefore: null, loyaltyAfter: null };
  const defenders = [defender, ...defender.reinforcements];

  if (
    defenders.some(({ units }) =>
      units.some(({ amountAfter }) => amountAfter > 0),
    )
  ) {
    return { ...unchanged, failureReason: 'defenders-survived' as const };
  }

  if (!attacker.hero?.healthAfter) {
    return { ...unchanged, failureReason: 'no-surviving-hero' as const };
  }

  const { hasFreeSlot, ownerHoldings } = getOccupationSlots(
    database,
    villageId,
    target.ownerVillageId,
  );

  if (!hasFreeSlot) {
    return { ...unchanged, failureReason: 'no-free-oasis-slot' as const };
  }

  const reduction = calculateOasisLoyaltyReduction(ownerHoldings);

  const loyalty = adjustLoyalty(database, targetTileId, -reduction, resolvesAt);

  if (loyalty.loyaltyAfter > 0) {
    return { ...loyalty, failureReason: 'loyalty-not-zero' as const };
  }

  applyOasisOccupation(database, villageId, targetTileId, resolvesAt, target);

  return { ...loyalty, failureReason: null };
};

const reportOasisOccupation = (
  database: DbFacade,
  { originTileId, targetTileId, resolvesAt, villageId }: OccupationEvent,
  ownerVillageId: number | null,
  { statistics, siegeResults, outcome: outcomeWithCapacity }: CombatResult,
  { attacker, defender, reinforcements }: ReturnType<typeof applyCombatOutcome>,
  {
    loyaltyBefore,
    loyaltyAfter,
    failureReason,
  }: ReturnType<typeof resolveConquest>,
) => {
  const { totalCarryCapacity: _capacity, ...outcome } = outcomeWithCapacity;
  const report = {
    ...outcome,
    timestamp: resolvesAt,
    originTileId,
    targetTileId,
    isRaid: false,
    attackerPoints: statistics.attacker.points,
    defenderPoints: statistics.defender.points,
    attacker,
    defender,
    reinforcements,
    siegeResults,
    loyaltyBefore,
    loyaltyAfter,
    conquest: {
      target: 'oasis' as const,
      succeeded: failureReason === null,
      failureReason,
    },
  };

  const defenders = [defender, ...reinforcements].flatMap(({ units }) => units);
  insertBattleReports(
    database,
    {
      ...report,
      villageId,
      outcome: `attacker${getLossOutcome(attacker.units)}`,
    },
    ownerVillageId === null
      ? undefined
      : {
          villageId: ownerVillageId,
          outcome: `defender${getLossOutcome(defenders)}`,
        },
  );
};

export const fightForOasis = (
  database: DbFacade,
  event: OccupationEvent,
  target: OccupationTarget,
) => {
  const { ownerVillageId } = target;
  const context = getCombatContext(database, event);
  const combat = resolveCombatWithDefence(context.input);
  const { battle } = combat;
  const result = applyCombatOutcome(database, event, context, combat, 'oasis');
  const conquest = resolveConquest(database, event, target, battle);

  reportOasisOccupation(
    database,
    event,
    ownerVillageId,
    battle,
    result,
    conquest,
  );

  return {
    survivors: result.survivors,
    cleared:
      ownerVillageId === null &&
      conquest.failureReason !== null &&
      !battle.defender.units.some(({ amountAfter }) => amountAfter > 0),
    reinforcementTileIds: context.participants.reinforcements.map(
      ({ tileId }) => tileId,
    ),
  };
};
