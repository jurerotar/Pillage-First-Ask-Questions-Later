import { z } from 'zod';
import { villageSchema } from '@pillage-first/types/models/village';
import { calculateComputedEffect } from '@pillage-first/utils/game/calculate-computed-effect';
import {
  selectMovementTargetExistsQuery,
  selectRaidTargetQuery,
} from '../../../queries/troop-movement-queries';
import { resolveCombatWithDefence } from '../../../utils/combat-engine';
import {
  applyCombatOutcome,
  getCombatContext,
  getLossOutcome,
  stealResourcesFromTarget,
} from '../../../utils/combat-state';
import { getVillageEffects } from '../../../utils/effects';
import { scheduleOasisRepopulationIfEligible } from '../../../utils/oasis';
import { insertBattleReports } from '../../../utils/report';
import { capturePrisoners } from '../../../utils/traps';
import {
  createReturnMovement,
  getMovementDuration,
  getTravelDuration,
  isVillageOrOasis,
  returnTroopsOnArrival,
  validateTroopDeparture,
} from '../../../utils/troop-movements';
import { removeTroops } from '../../../utils/troops';
import { combatDefensesSchema } from '../../../utils/zod/battle-schemas';
import { coercedBooleanSchema } from '../../../utils/zod/primitive-schemas';
import { defineEventResolver } from '../resolver';

const raidTargetSchema = combatDefensesSchema.extend({
  villageId: villageSchema.shape.id.nullable(),
  kind: z.enum(['village', 'oasis']),
});

export const raidMovementResolver = defineEventResolver<'troopMovementRaid'>(
  (database, event) => ({
    validate: () => {
      const { originTileId, targetTileId } = event;

      if (originTileId === targetTileId) {
        return ['A village cannot raid itself'];
      }

      const tileExists = database.selectValue({
        sql: selectMovementTargetExistsQuery,
        bind: { $target_tile_id: targetTileId },
        schema: coercedBooleanSchema,
      });

      const errors = tileExists ? [] : ['Target tile does not exist'];

      if (!isVillageOrOasis(database, targetTileId)) {
        errors.push('Target must be a village or an oasis');
      }

      if (errors.length === 0) {
        errors.push(...validateTroopDeparture(database, event));
      }

      return errors;
    },
    duration: () => {
      return getMovementDuration(database, () => {
        return getTravelDuration(database, event);
      });
    },
    afterInsert: () => {
      const { originTileId, troops } = event;

      removeTroops(database, originTileId, originTileId, troops);
    },
  }),
  (database, event, createEvents) => {
    if (event.onArrival === 'return') {
      return returnTroopsOnArrival(database, createEvents, event);
    }

    const target = database.selectObject({
      sql: selectRaidTargetQuery,
      bind: { $tile_id: event.targetTileId },
      schema: raidTargetSchema,
    });

    if (!target) {
      return returnTroopsOnArrival(database, createEvents, event);
    }

    const { villageId: targetVillageId, kind, ...defenses } = target;
    const context = getCombatContext(database, event, defenses);

    const combat = resolveCombatWithDefence(context.input);
    const { battle } = combat;

    if (
      kind === 'village' &&
      targetVillageId !== null &&
      context.input.defender.tribe === 'gauls'
    ) {
      capturePrisoners(database, event, targetVillageId, battle);
    }

    const { villageId, resolvesAt, originTileId, targetTileId } = event;
    const { survivors, attacker, defender, reinforcements } =
      applyCombatOutcome(database, event, context, combat, kind);

    const { totalCarryCapacity, ...outcome } = battle.outcome;

    let crannyCapacity = 0;

    const effects =
      totalCarryCapacity > 0
        ? getVillageEffects(database, targetTileId, 'crannyCapacity')
        : [];

    if (effects.some(({ type }) => type === 'base')) {
      const { total } = calculateComputedEffect(
        'crannyCapacity',
        effects,
        targetTileId,
      );

      crannyCapacity = total;
    }

    const loot = stealResourcesFromTarget(
      database,
      targetTileId,
      resolvesAt,
      totalCarryCapacity,
      crannyCapacity,
    );

    const defenders = [defender, ...reinforcements].flatMap(
      ({ units }) => units,
    );

    insertBattleReports(
      database,
      {
        ...outcome,
        loot,
        villageId,
        timestamp: resolvesAt,
        originTileId,
        targetTileId,
        isRaid: true,
        attackerPoints: battle.statistics.attacker.points,
        defenderPoints: battle.statistics.defender.points,
        attacker,
        defender,
        reinforcements,
        siegeResults: battle.siegeResults,
        outcome: `attacker${getLossOutcome(attacker.units)}`,
      },
      targetVillageId === null
        ? undefined
        : {
            villageId: targetVillageId,
            outcome: `defender${getLossOutcome(defenders)}`,
          },
    );

    if (
      kind === 'oasis' &&
      !defenders.some(({ amountAfter }) => amountAfter > 0)
    ) {
      scheduleOasisRepopulationIfEligible(
        createEvents,
        database,
        targetTileId,
        resolvesAt,
        'clear',
      );
    }

    createReturnMovement(database, createEvents, event, survivors, loot);

    return {
      affectedVillageIds: [villageId, targetVillageId],
      affectedTileIds: [
        originTileId,
        targetTileId,
        ...reinforcements.map(({ tileId }) => tileId),
      ],
    };
  },
);
