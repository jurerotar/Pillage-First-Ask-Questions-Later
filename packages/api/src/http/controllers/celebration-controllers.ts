import { z } from 'zod';
import {
  CULTURE_POINTS_CELEBRATION_COSTS,
  calculateCulturePointsCelebrationDuration,
  calculateCulturePointsCelebrationReward,
} from '@pillage-first/game-assets/utils/culture-points';
import {
  celebrationSchema,
  culturePointsCelebrationTypeSchema,
} from '@pillage-first/types/models/celebration';
import { speedSchema } from '@pillage-first/types/models/server';
import { getDeveloperSettings } from '../../cache/developer-settings-cache';
import { completeCelebrationQuestsQuery } from '../../queries/quest-queries';
import { requireVillageBuildingLevel } from '../../utils/buildings';
import { getActiveCelebration } from '../../utils/celebration';
import {
  addPlayerCulturePoints,
  calculatePlayerCulturePointsProduction,
  calculateVillageCulturePointsProduction,
} from '../../utils/culture-points';
import { subtractResourceSiteResourcesAt } from '../../utils/resource-site';
import { getVillagePlayerId, getVillageTileId } from '../../utils/village';
import { createController } from '../controller';
import { celebrationPathSchema } from './schemas/celebration-schemas';

export const getVillageCelebration = createController(
  '/villages/:villageId/celebration',
  {
    summary: 'Get the active Town Hall celebration',
    requestParams: { path: celebrationPathSchema },
    response: celebrationSchema.nullable(),
  },
)(({ database, path: { villageId } }) => {
  return getActiveCelebration(database, villageId, Date.now());
});

export const startVillageCelebration = createController(
  '/villages/:villageId/celebration',
  'post',
  {
    summary: 'Start a Town Hall celebration',
    requestParams: { path: celebrationPathSchema },
    requestBody: z.strictObject({
      celebrationType: culturePointsCelebrationTypeSchema,
    }),
  },
)(
  ({
    database,
    context: { playerId },
    path: { villageId },
    body: { celebrationType },
  }) => {
    database.transaction((tx) => {
      const now = Date.now();

      if (getVillagePlayerId(tx, villageId) !== playerId) {
        throw new Error('Village does not belong to player');
      }

      const townHallLevel = requireVillageBuildingLevel(
        tx,
        villageId,
        'TOWN_HALL',
        'Town Hall is required',
      );

      if (celebrationType === 'large' && townHallLevel < 10) {
        throw new Error('Large celebrations require Town Hall level 10');
      }

      if (getActiveCelebration(tx, villageId, now)) {
        throw new Error('Town Hall is already holding a celebration');
      }

      const { isFreeCelebrationsEnabled, isInstantCelebrationsEnabled } =
        getDeveloperSettings(tx);

      if (!isFreeCelebrationsEnabled) {
        const cost = CULTURE_POINTS_CELEBRATION_COSTS[celebrationType];
        const [wood, clay, iron, wheat] = cost;

        subtractResourceSiteResourcesAt(
          tx,
          getVillageTileId(tx, villageId),
          now,
          ({ currentWood, currentClay, currentIron, currentWheat }) => {
            if (
              currentWood < wood ||
              currentClay < clay ||
              currentIron < iron ||
              currentWheat < wheat
            ) {
              throw new Error('Not enough resources');
            }

            return cost;
          },
        );
      }

      if (!isInstantCelebrationsEnabled) {
        const speed = tx.selectValue({
          sql: 'SELECT speed FROM servers LIMIT 1;',
          schema: speedSchema,
        })!;

        const duration = calculateCulturePointsCelebrationDuration({
          celebrationType,
          townHallLevel,
          serverSpeed: speed,
        });

        tx.exec({
          sql: `
          UPDATE villages
          SET celebration_type = $type, celebration_ends_at = $ends_at
          WHERE id = $village_id;
        `,
          bind: {
            $village_id: villageId,
            $type: celebrationType,
            $ends_at: now + duration,
          },
        });
      }

      const production = calculatePlayerCulturePointsProduction(tx, playerId);
      const reward = calculateCulturePointsCelebrationReward(
        celebrationType,
        celebrationType === 'small'
          ? calculateVillageCulturePointsProduction(tx, villageId)
          : production,
      );

      addPlayerCulturePoints(tx, reward, now, playerId, production);

      tx.exec({
        sql: `
        UPDATE culture_points
        SET celebrations_held = celebrations_held + 1
        WHERE player_id = $player_id;
      `,
        bind: { $player_id: playerId },
      });
      tx.exec({
        sql: completeCelebrationQuestsQuery,
        bind: { $completed_at: now, $player_id: playerId },
      });
    });
  },
);
