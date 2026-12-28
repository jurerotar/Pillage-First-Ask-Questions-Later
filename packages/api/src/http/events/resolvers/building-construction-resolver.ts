import type { GameEvent } from '@pillage-first/types/models/game-event';
import {
  assessBuildingAffordability,
  assessBuildingConstructionRequirements,
  createBuildingPlaceholder,
  isBuildingQueueFull,
} from '../../../utils/buildings';
import { recordConstructionCancellation } from '../../../utils/scheduled-building-upgrades';
import { getVillageTileId } from '../../../utils/village';
import { coercedBooleanSchema } from '../../../utils/zod/primitive-schemas';
import { defineEventResolver, type Resolver } from '../resolver';

const resolveBuildingConstruction: Resolver<
  GameEvent<'buildingConstruction'>
> = (database, args, createEvents) => {
  const {
    villageId,
    buildingFieldId,
    buildingId,
    level,
    previousLevel,
    startsAt,
  } = args;

  const result = {
    affectedVillageIds: [villageId],
    affectedTileIds: [getVillageTileId(database, villageId)],
  };

  const { canAfford, missingResources } = assessBuildingAffordability(
    database,
    args,
    startsAt,
  );

  if (!canAfford) {
    recordConstructionCancellation(database, args, startsAt, {
      type: 'missing-resources',
      missingResources,
    });

    return result;
  }

  createBuildingPlaceholder(database, villageId, buildingFieldId, buildingId);

  createEvents<'buildingLevelChange'>(database, {
    villageId,
    level,
    previousLevel,
    startsAt,
    buildingFieldId,
    buildingId,
    type: 'buildingLevelChange',
  });

  return result;
};

export const buildingConstructionResolver =
  defineEventResolver<'buildingConstruction'>(
    (database, event) => ({
      validate: (now) => {
        const { villageId, buildingFieldId, buildingId } = event;

        if (isBuildingQueueFull(database, villageId, buildingFieldId)) {
          return ['Building construction queue is full'];
        }

        const isBuildingFieldOccupied = database.selectValue({
          sql: `
            SELECT EXISTS (
              SELECT 1
              FROM
                building_fields
              WHERE
                village_id = $village_id
                AND field_id = $building_field_id
                AND level > 0
            ) AS is_occupied;
          `,
          bind: {
            $village_id: villageId,
            $building_field_id: buildingFieldId,
          },
          schema: coercedBooleanSchema,
        });

        if (isBuildingFieldOccupied) {
          return ['Building field is already occupied'];
        }

        const { canBuild } = assessBuildingConstructionRequirements(
          database,
          villageId,
          buildingId,
          { buildingFieldId },
        );

        if (!canBuild) {
          return ['Building requirements are not met'];
        }

        // The cost is charged by the follow-up level change event, so it has to
        // be checked here for the request itself to be rejected.
        if (!assessBuildingAffordability(database, event, now).canAfford) {
          return ['Not enough resources'];
        }

        return [];
      },
      duration: () => 0,
    }),
    resolveBuildingConstruction,
  );
