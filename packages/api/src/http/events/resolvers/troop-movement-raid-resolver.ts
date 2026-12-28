import { z } from 'zod';
import { villageSchema } from '@pillage-first/types/models/village';
import { calculateComputedEffect } from '@pillage-first/utils/game/calculate-computed-effect';
import { resolveCombat } from '../../../combat-engine';
import { selectMovementTargetExistsQuery } from '../../../queries/troop-movement-queries';
import {
  applyCombatOutcome,
  getCombatContext,
  getLossOutcome,
  stealResourcesFromTarget,
} from '../../../utils/combat';
import { getVillageEffects } from '../../../utils/effects';
import { scheduleOasisRepopulationIfEligible } from '../../../utils/oasis';
import { assessBattleQuestCompletion } from '../../../utils/quests';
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
import { coercedBooleanSchema } from '../../../utils/zod/primitive-schemas';
import { defineEventResolver } from '../resolver';

export const raidMovementResolver = defineEventResolver<'troopMovementRaid'>(
  (database, event) => ({
    validate: () => {
      const { targetTileId } = event;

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
      sql: `
        SELECT id AS villageId, 'village' AS kind FROM villages WHERE tile_id = $tile
        UNION ALL
        SELECT village_id, 'oasis' FROM oasis WHERE tile_id = $tile
        LIMIT 1
      `,
      bind: { $tile: event.targetTileId },
      schema: z.object({
        villageId: villageSchema.shape.id.nullable(),
        kind: z.enum(['village', 'oasis']),
      }),
    });

    if (!target) {
      return returnTroopsOnArrival(database, createEvents, event);
    }

    const context = getCombatContext(database, event);

    const battle = resolveCombat(context.input);

    if (
      target.kind === 'village' &&
      target.villageId !== null &&
      context.input.defender.tribe === 'gauls'
    ) {
      capturePrisoners(database, event, target.villageId, battle);
    }

    const { villageId, resolvesAt, originTileId, targetTileId } = event;
    const { survivors, attacker, defender, reinforcements } =
      applyCombatOutcome(database, event, context, battle, target.kind);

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
    const defenderLoss = getLossOutcome(defenders);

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
      target.villageId === null
        ? undefined
        : {
            villageId: target.villageId,
            outcome: `defender${defenderLoss}`,
          },
    );

    if (attacker.playerId !== null && defenderLoss !== 'NoLoss') {
      assessBattleQuestCompletion(database, resolvesAt, attacker.playerId);
    }

    if (
      target.kind === 'oasis' &&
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
      affectedVillageIds: [villageId, target.villageId],
      affectedTileIds: [
        originTileId,
        targetTileId,
        ...reinforcements.map(({ tileId }) => tileId),
      ],
    };
  },
);
