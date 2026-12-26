import type { GameEvent } from '@pillage-first/types/models/game-event';
import { scoutingReportSchema } from '@pillage-first/types/models/report';
import { villageSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import type { ScoutingResult } from '../combat-engine';
import {
  selectMovementTargetVillageIdByTileIdQuery,
  selectScoutedDefensesQuery,
} from '../queries/troop-movement-queries';
import type { getCombatParticipants } from './combat';
import { insertScoutingReport } from './report';
import { calculateResourceSiteResourcesAt } from './resource-site';

export const reportScoutingMission = (
  database: DbFacade,
  event: GameEvent<'troopMovementScouting'>,
  { defender, reinforcements }: ReturnType<typeof getCombatParticipants>,
  {
    attacker,
    detected,
    successful,
  }: {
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

  if (detected) {
    const defenderVillageId = database.selectValue({
      sql: selectMovementTargetVillageIdByTileIdQuery,
      bind: { $tile_id: targetTileId },
      schema: villageSchema.shape.id.nullable(),
    });

    if (defenderVillageId != null) {
      insertScoutingReport(database, {
        ...report,
        villageId: defenderVillageId,
        perspective: 'defender',
        outcome: successful ? 'scoutDefenderSomeLoss' : 'scoutDefenderFullLoss',
      });
    }
  }

  if (!successful) {
    return;
  }

  const resources =
    scoutingTarget === 'resources'
      ? calculateResourceSiteResourcesAt(database, targetTileId, resolvesAt)
      : null;

  const defensiveStructures =
    scoutingTarget === 'defensiveStructures'
      ? database.selectObjects({
          sql: selectScoutedDefensesQuery,
          bind: { $tile_id: targetTileId },
          schema:
            scoutingReportSchema.shape.scouting.shape.defensiveStructures
              .element,
        })
      : [];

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
    defensiveStructures,
  });
};
