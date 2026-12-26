import type { GameEvent } from '@pillage-first/types/models/game-event';
import { scoutingReportSchema } from '@pillage-first/types/models/report';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { selectScoutedDefensesQuery } from '../queries/troop-movement-queries';
import { getCombatParticipants } from './combat';
import { insertScoutingReport } from './report';
import { calculateResourceSiteResourcesAt } from './resource-site';

export const reportScoutingMission = (
  database: DbFacade,
  event: GameEvent<'troopMovementScouting'>,
) => {
  const { villageId, originTileId, targetTileId, resolvesAt, scoutingTarget } =
    event;
  const { attacker, defender, reinforcements } = getCombatParticipants(
    database,
    event,
  );

  const resources =
    scoutingTarget === 'resources'
      ? calculateResourceSiteResourcesAt(database, targetTileId, resolvesAt)
      : null;

  const defensiveStructures =
    scoutingTarget === 'defensiveStructures' && defender.homeVillageId !== null
      ? database.selectObjects({
          sql: selectScoutedDefensesQuery,
          bind: { $village_id: defender.homeVillageId },
          schema:
            scoutingReportSchema.shape.scouting.shape.defensiveStructures
              .element,
        })
      : [];

  insertScoutingReport(database, {
    villageId,
    originTileId,
    targetTileId,
    timestamp: resolvesAt,
    target: scoutingTarget,
    perspective: 'attacker',
    successful: true,
    outcome: 'scoutAttackerNoLoss',
    attacker: {
      tribe: attacker.tribe,
      units: attacker.troops.map(({ unitId, amount }) => ({
        unitId,
        amountBefore: amount,
        amountAfter: amount,
      })),
    },
    defender: {
      tribe: defender.tribe,
      units: defender.troops,
      reinforcements: reinforcements.map(({ tileId, tribe, troops }) => ({
        tileId,
        tribe,
        units: troops,
      })),
    },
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
