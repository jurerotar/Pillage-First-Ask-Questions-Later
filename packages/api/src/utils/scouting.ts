import type { GameEvent } from '@pillage-first/types/models/game-event';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  selectDefenseScoutingTargetQuery,
  selectResourceScoutingTargetQuery,
} from '../queries/troop-movement-queries';
import type { ScoutingResult } from './combat-engine';
import type { getCombatParticipants } from './combat-state';
import { insertScoutingReport } from './report';
import { calculateResourceSiteResourcesAt } from './resource-site';
import {
  type ScoutingTargetRow,
  scoutingTargetRowSchema,
} from './zod/battle-schemas';

export const getScoutingTarget = (
  database: DbFacade,
  {
    targetTileId,
    scoutingTarget,
  }: Pick<
    GameEvent<'troopMovementScouting'>,
    'targetTileId' | 'scoutingTarget'
  >,
) => {
  return database.selectObject({
    sql:
      scoutingTarget === 'resources'
        ? selectResourceScoutingTargetQuery
        : selectDefenseScoutingTargetQuery,
    bind: { $tile_id: targetTileId },
    schema: scoutingTargetRowSchema,
  });
};

export const reportScoutingMission = (
  database: DbFacade,
  event: GameEvent<'troopMovementScouting'>,
  { defender, reinforcements }: ReturnType<typeof getCombatParticipants>,
  {
    target,
    attacker,
    detected,
    successful,
  }: {
    target: ScoutingTargetRow;
    attacker: ScoutingResult['attacker'];
    detected: boolean;
    successful: boolean;
  },
) => {
  const { villageId, originTileId, targetTileId, resolvesAt, scoutingTarget } =
    event;

  const report = {
    originTileId,
    targetTileId,
    targetPlayerId: defender.ownerId,
    timestamp: resolvesAt,
    target: scoutingTarget,
    successful,
    attacker,
    defender: {
      tribe: defender.tribe,
      units: defender.troops,
      reinforcements: reinforcements.map(({ tileId, tribe, troops }) => ({
        tileId,
        tribe,
        units: troops,
      })),
    },
  };

  if (detected && target.villageId !== null) {
    insertScoutingReport(database, {
      ...report,
      villageId: target.villageId,
      perspective: 'defender',
      outcome: successful ? 'scoutDefenderSomeLoss' : 'scoutDefenderFullLoss',
    });
  }

  if (!successful) {
    return;
  }

  const resources =
    scoutingTarget === 'resources'
      ? calculateResourceSiteResourcesAt(database, targetTileId, resolvesAt)
      : null;

  insertScoutingReport(database, {
    ...report,
    villageId,
    perspective: 'attacker',
    outcome: detected ? 'scoutAttackerSomeLoss' : 'scoutAttackerNoLoss',
    resources: resources
      ? {
          wood: resources.currentWood,
          clay: resources.currentClay,
          iron: resources.currentIron,
          wheat: resources.currentWheat,
        }
      : undefined,
    defensiveStructures: target.defensiveStructures,
  });
};
