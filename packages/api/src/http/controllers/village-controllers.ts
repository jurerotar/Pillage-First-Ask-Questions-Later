import { z } from 'zod';
import { occupiableOasisDtoSchema } from '@pillage-first/types/dtos/oasis';
import {
  rearrangeBuildingFieldsDtoSchema,
  villageCulturePointsDtoSchema,
} from '@pillage-first/types/dtos/village';
import { gatherersHutExpeditionsSchema } from '@pillage-first/types/models/gatherers-hut-expeditions';
import { villageSchema } from '@pillage-first/types/models/village';
import {
  createRearrangeSourceFieldsTableQuery,
  deleteRearrangedBuildingFieldsQuery,
  dropRearrangeSourceFieldsTableQuery,
  insertRearrangedBuildingFieldsMaterializedQuery,
  insertRearrangedBuildingFieldsQuery,
  selectInvalidRearrangeSourceFieldCountMaterializedQuery,
  selectInvalidRearrangeSourceFieldCountQuery,
  selectOccupiableOasisInRangeQuery,
  selectVillageBySlugQuery,
  updateRearrangedBuildingFieldEffectsQuery,
  updateRearrangedBuildingFieldEventsQuery,
  updateRearrangedScheduledBuildingUpgradesQuery,
} from '../../queries/village-queries';
import {
  calculatePlayerCulturePointsProduction,
  calculateVillageCulturePointsProduction,
  getPlayerCulturePointsRequirementContext,
  updatePlayerCulturePointsAt,
} from '../../utils/culture-points';
import { getVillagePlayerId } from '../../utils/village';
import { cleanUpVillage } from '../../utils/village-cleanup/clean-up-village';
import {
  coercedBooleanSchema,
  numberSchema,
} from '../../utils/zod/primitive-schemas';
import { createController } from '../controller';
import {
  mapOccupiableOasisRowToDto,
  mapVillageBySlug,
} from './mappers/village-mapper';
import {
  getOccupiableOasisInRangeRowSchema,
  getVillageBySlugSchema,
} from './schemas/village-schemas';

export const getVillageBySlug = createController('/villages/:villageSlug', {
  summary: 'Get village by slug',
  requestParams: {
    path: z.strictObject({
      villageSlug: z.string(),
    }),
  },
  response: villageSchema,
})(({ database, path: { villageSlug } }) => {
  const row = database.selectObject({
    sql: selectVillageBySlugQuery,
    bind: { $slug: villageSlug },
    schema: getVillageBySlugSchema,
  })!;

  return mapVillageBySlug(row);
});

export const abandonVillage = createController(
  '/villages/:villageId',
  'delete',
  {
    summary: 'Abandon a village',
    requestParams: {
      path: z.strictObject({
        villageId: z.coerce.number().int().positive(),
      }),
    },
  },
)(({ database, context: { playerId }, path: { villageId } }) => {
  database.transaction((tx) => {
    const hasAnotherVillage = tx.selectValue({
      sql: `
      SELECT EXISTS (
        SELECT 1 FROM villages
        WHERE player_id = $player_id AND id <> $village_id
      )
      FROM villages
      WHERE id = $village_id AND player_id = $player_id
    `,
      bind: { $village_id: villageId, $player_id: playerId },
      schema: coercedBooleanSchema,
    });

    if (hasAnotherVillage === undefined) {
      throw new Error('Village does not belong to player');
    }

    if (!hasAnotherVillage) {
      throw new Error('Cannot abandon your last village');
    }

    const now = Date.now();
    updatePlayerCulturePointsAt(tx, now, playerId);
    cleanUpVillage(tx, villageId, now);

    tx.exec({
      sql: 'DELETE FROM villages WHERE id = $village AND player_id = $player',
      bind: { $village: villageId, $player: playerId },
    });
  });
});

export const getOccupiableOasisInRange = createController(
  '/villages/:villageId/occupiable-oasis',
  {
    summary: 'Get occupiable oasis in range',
    requestParams: {
      path: z.strictObject({
        villageId: z.coerce.number(),
      }),
    },
    response: z.array(occupiableOasisDtoSchema),
  },
)(({ database, path: { villageId } }) => {
  const rows = database.selectObjects({
    sql: selectOccupiableOasisInRangeQuery,
    bind: {
      $village_id: villageId,
      $radius: 3,
    },
    schema: getOccupiableOasisInRangeRowSchema,
  });
  return rows.map(mapOccupiableOasisRowToDto);
});

export const getGatherersHutExpeditions = createController(
  '/villages/:villageId/gatherers-hut/expeditions',
  {
    summary: 'Get Gatherers Hut expeditions',
    requestParams: {
      path: z.strictObject({
        villageId: z.coerce.number(),
      }),
    },
    response: gatherersHutExpeditionsSchema,
  },
)(({ database, path: { villageId } }) => {
  const completed = database.selectValue({
    sql: `
        SELECT COALESCE((
          SELECT completed
          FROM
            gatherers_hut_expeditions
          WHERE
            village_id = $village_id
        ), 0);
      `,
    bind: {
      $village_id: villageId,
    },
    schema: gatherersHutExpeditionsSchema.shape.completed,
  })!;

  return gatherersHutExpeditionsSchema.parse({
    completed,
  });
});

export const getVillageCulturePoints = createController(
  '/villages/:villageId/culture-points',
  {
    summary: 'Get village and player culture points',
    requestParams: {
      path: z.strictObject({
        villageId: z.coerce.number(),
      }),
    },
    response: villageCulturePointsDtoSchema,
  },
)(({ database, path: { villageId } }) => {
  const now = Date.now();
  const playerId = getVillagePlayerId(database, villageId);

  const playerCulturePointsProduction = calculatePlayerCulturePointsProduction(
    database,
    playerId,
  );

  const culturePoints = updatePlayerCulturePointsAt(
    database,
    now,
    playerId,
    playerCulturePointsProduction,
  )!;

  return villageCulturePointsDtoSchema.parse({
    culturePoints,
    currentVillageCulturePointsProduction:
      calculateVillageCulturePointsProduction(database, villageId),
    playerCulturePointsProduction,
    ...getPlayerCulturePointsRequirementContext(database, playerId),
  });
});

export const rearrangeBuildingFields = createController(
  '/villages/:villageId/building-fields',
  'patch',
  {
    summary: 'Rearrange building fields',
    requestParams: {
      path: z.strictObject({
        villageId: z.coerce.number(),
      }),
    },
    requestBody: rearrangeBuildingFieldsDtoSchema,
  },
)(({ database, path: { villageId }, body: updates }) => {
  database.transaction(() => {
    database.exec({
      sql: dropRearrangeSourceFieldsTableQuery,
    });

    database.exec({
      sql: createRearrangeSourceFieldsTableQuery,
      bind: {
        $village_id: villageId,
      },
    });

    // On the 22-slot village layout, both queries benefited from materializing
    // the JSON rows starting at 13 occupied movable fields. Sparse layouts regressed.
    const materialize =
      updates.length <= 22 &&
      updates.filter(
        ({ buildingFieldId, buildingId }) =>
          buildingFieldId >= 19 && buildingFieldId <= 38 && buildingId !== null,
      ).length >= 13;
    const serializedUpdates = JSON.stringify(updates);
    const sourceArgs = {
      bind: { $updates: serializedUpdates },
      schema: numberSchema,
    };
    const invalidSourceFieldCount = materialize
      ? database.selectValue({
          sql: selectInvalidRearrangeSourceFieldCountMaterializedQuery,
          ...sourceArgs,
        })
      : database.selectValue({
          sql: selectInvalidRearrangeSourceFieldCountQuery,
          ...sourceArgs,
        });

    if (invalidSourceFieldCount! > 0) {
      throw new Error('Invalid rearranged building source field');
    }

    const bind = { $village_id: villageId, $updates: serializedUpdates };
    database.exec({ sql: deleteRearrangedBuildingFieldsQuery, bind });
    if (materialize) {
      database.exec({
        sql: insertRearrangedBuildingFieldsMaterializedQuery,
        bind,
      });
    } else {
      database.exec({ sql: insertRearrangedBuildingFieldsQuery, bind });
    }

    // Keep building effects attached to the field that now contains their source building.
    database.exec({
      sql: updateRearrangedBuildingFieldEffectsQuery,
      bind,
    });

    // Update events
    // We only update events of types that have buildingFieldId and buildingId in meta
    database.exec({
      sql: updateRearrangedBuildingFieldEventsQuery,
      bind,
    });

    database.exec({
      sql: updateRearrangedScheduledBuildingUpgradesQuery,
      bind,
    });

    database.exec({
      sql: dropRearrangeSourceFieldsTableQuery,
    });
  });
});
