import { z } from 'zod';
import {
  calculateHuntersLodgeHuntCost,
  calculateHuntersLodgeHuntDuration,
  getHunterLodgeCatchableAnimals,
} from '@pillage-first/game-assets/utils/hunters-lodge';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { speedSchema } from '@pillage-first/types/models/server';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { villageSchema } from '@pillage-first/types/models/village';
import { randomArrayElement } from '@pillage-first/utils/random';
import { getDeveloperSettings } from '../../../cache/developer-settings-cache';
import { selectVillageEventExistsByTypeQuery } from '../../../queries/event-queries';
import { selectVillageAndFirstOasisTileIdsQuery } from '../../../queries/map-queries';
import { getVillageBuildingLevel } from '../../../utils/buildings';
import { recordCapturedAnimals } from '../../../utils/hunting-history';
import { insertHuntingPartyReport } from '../../../utils/report';
import { addTroops } from '../../../utils/troops';
import { coercedBooleanSchema } from '../../../utils/zod/primitive-schemas';
import { defineEventResolver, type Resolver } from '../resolver';

const huntingVillageRowSchema = z.strictObject({
  villageTileId: villageSchema.shape.tileId,
  playerId: villageSchema.shape.playerId,
  sourceTileId: tileIdSchema,
});

const resolveHuntersLodgeHunt: Resolver<GameEvent<'huntersLodgeHunt'>> = (
  database,
  args,
) => {
  const { huntingPartyLevel, resolvesAt, villageId } = args;

  const huntersLodge = database.selectObject({
    sql: selectVillageAndFirstOasisTileIdsQuery,
    bind: {
      $village_id: villageId,
    },
    schema: huntingVillageRowSchema,
  })!;

  const catchableAnimals = getHunterLodgeCatchableAnimals(huntingPartyLevel);
  const unitId = randomArrayElement(catchableAnimals);

  addTroops(database, huntersLodge.villageTileId, huntersLodge.sourceTileId, {
    [unitId]: 1,
  });

  insertHuntingPartyReport(database, {
    villageId,
    timestamp: resolvesAt,
    villageTileId: huntersLodge.villageTileId,
    unitId,
    amount: 1,
  });

  recordCapturedAnimals(
    database,
    { [unitId]: 1 },
    huntersLodge.playerId,
    resolvesAt,
  );

  return {
    affectedVillageIds: [villageId],
    affectedTileIds: [huntersLodge.villageTileId],
  };
};

export const huntersLodgeHuntResolver = defineEventResolver<'huntersLodgeHunt'>(
  (database, event) => ({
    validate: () => {
      const { villageId } = event;
      const huntersLodgeLevel = getVillageBuildingLevel(
        database,
        villageId,
        'HUNTERS_LODGE',
      );

      if (huntersLodgeLevel < 1) {
        return ["Hunter's Lodge does not exist"];
      }

      if (event.huntingPartyLevel > huntersLodgeLevel) {
        return ["Hunter's Lodge level is too low"];
      }

      const hasOngoingHunt = database.selectValue({
        sql: selectVillageEventExistsByTypeQuery,
        bind: {
          $village_id: villageId,
          $type: 'huntersLodgeHunt',
        },
        schema: coercedBooleanSchema,
      });

      if (hasOngoingHunt) {
        return ["Hunter's Lodge is busy"];
      }

      return [];
    },
    cost: () => {
      if (getDeveloperSettings(database).isFreeHuntingPartiesEnabled) {
        return [0, 0, 0, 0];
      }

      return calculateHuntersLodgeHuntCost(event.huntingPartyLevel);
    },
    duration: () => {
      if (getDeveloperSettings(database).isInstantUnitTravelEnabled) {
        return 0;
      }

      const speed = database.selectValue({
        sql: 'SELECT speed FROM servers LIMIT 1;',
        schema: speedSchema,
      })!;

      return calculateHuntersLodgeHuntDuration(event.huntingPartyLevel, speed);
    },
  }),
  resolveHuntersLodgeHunt,
);
