import { z } from 'zod';
import {
  calculateGatherersHutGatheringDuration,
  calculateGatherersHutGatheringResources,
  calculateGatherersHutPartySize,
} from '@pillage-first/game-assets/utils/gatherers-hut';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import { villageTroopDtoSchema } from '@pillage-first/types/dtos/player';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { gatherersHutExpeditionsSchema } from '@pillage-first/types/models/gatherers-hut-expeditions';
import { serverSchema, speedSchema } from '@pillage-first/types/models/server';
import { playableTribeSchema } from '@pillage-first/types/models/tribe';
import {
  getTroopAmount,
  troopEntries,
} from '@pillage-first/types/models/troop';
import { villageSchema } from '@pillage-first/types/models/village';
import { selectVillageEventExistsByTypeQuery } from '../../../queries/event-queries';
import { getVillageBuildingLevel } from '../../../utils/buildings';
import { assessGatheredResourceCountQuestCompletion } from '../../../utils/quests';
import { insertGatheringExpeditionReport } from '../../../utils/report';
import { addResourceSiteResourcesAt } from '../../../utils/resource-site';
import { addTroops, removeTroops } from '../../../utils/troops';
import { getVillageTileId } from '../../../utils/village';
import { coercedBooleanSchema } from '../../../utils/zod/primitive-schemas';
import { defineEventResolver, type Resolver } from '../resolver';

const gatheringDurationRowSchema = z.strictObject({
  seed: serverSchema.shape.seed,
  speed: speedSchema,
  completedGatheringTripCount: gatherersHutExpeditionsSchema.shape.completed,
});

const gatheringVillageTribeRowSchema = z.strictObject({
  villageTileId: villageSchema.shape.tileId,
  playerTribe: playableTribeSchema,
});

const gatheringVillageRowSchema = z.strictObject({
  tile_id: villageSchema.shape.tileId,
  player_id: villageSchema.shape.playerId,
  tribe_id: z.int(),
});

const resolveGatherersHutGatheringTrip: Resolver<
  GameEvent<'gatherersHutGatheringTrip'>
> = (database, args) => {
  const { resolvesAt, troops, villageId } = args;

  const sentTroopAmount = getTroopAmount(troops);

  const loot = calculateGatherersHutGatheringResources(sentTroopAmount);

  let totalGathered = 0;

  for (const amount of loot) {
    totalGathered += amount;
  }

  const village = database.selectObject({
    sql: `
      SELECT v.tile_id, v.player_id, p.tribe_id
      FROM villages v JOIN players p ON p.id = v.player_id
      WHERE v.id = $village_id;
    `,
    bind: { $village_id: villageId },
    schema: gatheringVillageRowSchema,
  })!;

  addTroops(database, village.tile_id, village.tile_id, troops);

  addResourceSiteResourcesAt(database, village.tile_id, resolvesAt, loot);

  database.exec({
    sql: `
      INSERT INTO gathering_resource_totals (player_id, amount)
      VALUES ($player_id, $amount)
      ON CONFLICT (player_id) DO UPDATE SET
        amount = gathering_resource_totals.amount + EXCLUDED.amount;
    `,
    bind: {
      $player_id: village.player_id,
      $amount: totalGathered,
    },
  });

  insertGatheringExpeditionReport(database, {
    villageId,
    timestamp: resolvesAt,
    villageTileId: village.tile_id,
    tribeId: village.tribe_id,
    loot,
    units: troops,
  });

  assessGatheredResourceCountQuestCompletion(
    database,
    resolvesAt,
    village.player_id,
  );

  database.exec({
    sql: `
      INSERT INTO gatherers_hut_expeditions (village_id, completed)
      VALUES ($village_id, 1)
      ON CONFLICT(village_id) DO UPDATE SET
        completed = completed + 1;
    `,
    bind: {
      $village_id: villageId,
    },
  });

  return {
    affectedVillageIds: [villageId],
    affectedTileIds: [village.tile_id],
  };
};

export const gatherersHutGatheringTripResolver =
  defineEventResolver<'gatherersHutGatheringTrip'>(
    (database, event) => ({
      validate: () => {
        const { villageId, troops } = event;

        const gatherersHutLevel = getVillageBuildingLevel(
          database,
          villageId,
          'GATHERERS_HUT',
        );

        if (gatherersHutLevel < 1) {
          return ["Gatherer's Hut does not exist"];
        }

        const hasOngoingGatheringTrip = database.selectValue({
          sql: selectVillageEventExistsByTypeQuery,
          bind: {
            $village_id: villageId,
            $type: 'gatherersHutGatheringTrip',
          },
          schema: coercedBooleanSchema,
        });

        if (hasOngoingGatheringTrip) {
          return ["Gatherer's Hut is busy"];
        }

        const { villageTileId, playerTribe } = database.selectObject({
          sql: `
            SELECT
              v.tile_id AS villageTileId,
              ti.tribe AS playerTribe
            FROM
              villages v
              JOIN players p ON p.id = v.player_id
              JOIN tribe_ids ti ON ti.id = p.tribe_id
            WHERE
              v.id = $village_id;
          `,
          bind: { $village_id: villageId },
          schema: gatheringVillageTribeRowSchema,
        })!;

        let troopAmount = 0;
        const entries = troopEntries(troops);

        for (const [unitId, amount] of entries) {
          const unit = getUnitDefinition(unitId);

          if (unit.id === 'HERO') {
            return ['Gathering trips can only include regular troops'];
          }

          if (unit.tribe !== playerTribe) {
            return [
              "Gathering trips can only include troops from player's tribe",
            ];
          }

          troopAmount += amount;
        }

        const maxPartySize = calculateGatherersHutPartySize(gatherersHutLevel);

        if (troopAmount > maxPartySize) {
          return ["Gatherer's Hut party size exceeded"];
        }

        if (entries.length === 1) {
          const [unitId, amount] = entries[0];
          const availableTroops =
            database.selectValue({
              sql: `
                SELECT t.amount
                FROM
                  troops t
                  JOIN unit_ids ui ON ui.id = t.unit_id
                WHERE
                  ui.unit = $unit_id
                  AND t.tile_id = $tile_id
                  AND t.source_tile_id = $tile_id;
              `,
              bind: {
                $unit_id: unitId,
                $tile_id: villageTileId,
              },
              schema: villageTroopDtoSchema.shape.amount,
            }) ?? 0;

          if (amount > availableTroops) {
            return ['Not enough idle troops available'];
          }

          return [];
        }

        const hasUnavailableTroops = database.selectValue({
          sql: `
            SELECT EXISTS (
              SELECT 1
              FROM json_each($troops) AS requested
                JOIN unit_ids u ON u.unit = requested.key
                LEFT JOIN troops t ON t.unit_id = u.id
                  AND t.tile_id = $tile_id
                  AND t.source_tile_id = $tile_id
              WHERE COALESCE(t.amount, 0) < requested.value
            );
          `,
          bind: {
            $troops: JSON.stringify(troops),
            $tile_id: villageTileId,
          },
          schema: coercedBooleanSchema,
        })!;

        if (hasUnavailableTroops) {
          return ['Not enough idle troops available'];
        }

        return [];
      },
      duration: () => {
        const isInstantUnitTravelEnabled = database.selectValue({
          sql: 'SELECT is_instant_unit_travel_enabled FROM developer_settings',
          schema: coercedBooleanSchema,
        });

        if (isInstantUnitTravelEnabled) {
          return 0;
        }

        const { completedGatheringTripCount, seed, speed } =
          database.selectObject({
            sql: `
              SELECT
                seed, speed,
                COALESCE((
                  SELECT completed
                  FROM
                    gatherers_hut_expeditions
                  WHERE
                    village_id = $village_id
                ), 0) AS completedGatheringTripCount
              FROM servers
              LIMIT 1;
            `,
            bind: {
              $village_id: event.villageId,
            },
            schema: gatheringDurationRowSchema,
          })!;

        return calculateGatherersHutGatheringDuration(
          seed,
          speed,
          event.villageId,
          completedGatheringTripCount,
        );
      },
      afterInsert: () => {
        const tileId = getVillageTileId(database, event.villageId);

        removeTroops(database, tileId, tileId, event.troops);
      },
    }),
    resolveGatherersHutGatheringTrip,
  );
