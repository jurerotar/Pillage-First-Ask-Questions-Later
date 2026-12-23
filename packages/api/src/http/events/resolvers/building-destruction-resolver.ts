import {
  getBuildingDataForLevel,
  getBuildingDefinition,
} from '@pillage-first/game-assets/utils/buildings';
import { specialFieldIds } from '@pillage-first/types/models/building-field';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { tribeSchema } from '@pillage-first/types/models/tribe';
import {
  updateBuildingEffectQuery,
  updatePopulationEffectQuery,
} from '../../../queries/effect-queries';
import { selectTribeByVillageId } from '../../../queries/village-queries';
import {
  getBuildingChangeDuration,
  trimTrapperCages,
  validateDowngrade,
} from '../../../utils/buildings';
import { updatePlayerCulturePointsAt } from '../../../utils/culture-points';
import { materializeLoyaltyAt } from '../../../utils/loyalty';
import { updateOasisEffectsForVillage } from '../../../utils/oasis';
import { updateResourceSiteResourcesAt } from '../../../utils/resource-site';
import {
  demolishBuilding,
  getVillagePlayerId,
  getVillageTileId,
} from '../../../utils/village';
import { defineEventResolver, type Resolver } from '../resolver';

const resolveBuildingDestruction: Resolver<GameEvent<'buildingDestruction'>> = (
  database,
  args,
) => {
  const { buildingFieldId, villageId, buildingId, previousLevel, resolvesAt } =
    args;
  const tileId = getVillageTileId(database, villageId);

  if (buildingId === 'RESIDENCE') {
    materializeLoyaltyAt(database, tileId, resolvesAt);
  }

  updateResourceSiteResourcesAt(database, tileId, resolvesAt);

  updatePlayerCulturePointsAt(
    database,
    resolvesAt,
    getVillagePlayerId(database, villageId),
  );

  // Remove building field
  demolishBuilding(database, villageId, buildingFieldId);

  if (buildingId === 'TRAPPER') {
    trimTrapperCages(database, villageId, 0);
  }

  // Remove or reset building effects depending on whether the building can be fully destroyed
  const tribe = database.selectValue({
    sql: selectTribeByVillageId,
    bind: { $village_id: villageId },
    schema: tribeSchema,
  })!;

  const effects = getBuildingDefinition(buildingId).effects(tribe);

  const isNonDestroyable = specialFieldIds.some((id) => id === buildingFieldId);

  if (isNonDestroyable) {
    // Building stays at level 0 → keep the effect rows but set their values to level 0
    if (effects.length === 1 || effects.length >= 8) {
      for (const { effectId, valuesPerLevel, type } of effects) {
        database.exec({
          sql: updateBuildingEffectQuery,
          bind: {
            $effect_id: effectId,
            $value: valuesPerLevel[0],
            $type: type,
            $village_id: villageId,
            $source_specifier: buildingFieldId,
          },
        });
      }
    } else {
      database.exec({
        sql: `
          UPDATE effects
          SET value = json_extract(effect.value, '$.value')
          FROM
            json_each($effects) AS effect
            JOIN effect_ids
              ON effect_ids.effect = json_extract(effect.value, '$.effectId')
            JOIN effect_type_ids
              ON effect_type_ids.type = json_extract(effect.value, '$.type')
          WHERE
            effects.effect_id = effect_ids.id
            AND effects.type_id = effect_type_ids.id
            AND effects.scope_id = (
              SELECT id FROM effect_scope_ids WHERE scope = 'village'
            )
            AND effects.source_id = (
              SELECT id FROM effect_source_ids WHERE source = 'building'
            )
            AND effects.tile_id = (
              SELECT tile_id FROM villages WHERE id = $village_id
            )
            AND effects.source_specifier = $source_specifier;
        `,
        bind: {
          $effects: JSON.stringify(
            effects.map(({ effectId, valuesPerLevel, type }) => ({
              effectId,
              type,
              value: valuesPerLevel[0],
            })),
          ),
          $village_id: villageId,
          $source_specifier: buildingFieldId,
        },
      });
    }
  } else {
    // Fully destroyable building → remove its effect rows entirely
    if (effects.length === 1) {
      database.exec({
        sql: `
          DELETE FROM effects
          WHERE
            tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
            AND effect_id = (
              SELECT id FROM effect_ids WHERE effect = $effect_id
            )
            AND source_specifier = $source_specifier;
        `,
        bind: {
          $village_id: villageId,
          $effect_id: effects[0].effectId,
          $source_specifier: buildingFieldId,
        },
      });
    } else {
      database.exec({
        sql: `
          DELETE
          FROM effects
          WHERE rowid IN (
            SELECT existing.rowid
            FROM json_each($effect_ids) AS effect
            JOIN effect_ids ON effect_ids.effect = effect.value
            CROSS JOIN effects existing ON existing.effect_id = effect_ids.id
            WHERE existing.tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
              AND existing.source_specifier = $source_specifier
          );
        `,
        bind: {
          $village_id: villageId,
          $effect_ids: JSON.stringify(effects.map(({ effectId }) => effectId)),
          $source_specifier: buildingFieldId,
        },
      });
    }
  }

  const hasCapacityEffects = effects.some(({ effectId }) => {
    return effectId === 'warehouseCapacity' || effectId === 'granaryCapacity';
  });

  if (hasCapacityEffects) {
    updateResourceSiteResourcesAt(database, tileId, resolvesAt);
  }

  // Reduce population
  const { population } = getBuildingDataForLevel(buildingId, previousLevel);
  const { population: level0Population } = getBuildingDataForLevel(
    buildingId,
    0,
  );

  database.exec({
    sql: updatePopulationEffectQuery,
    bind: {
      $village_id: villageId,
      $value: -population + (isNonDestroyable ? level0Population : 0),
    },
  });

  if (buildingId === 'WATERWORKS') {
    updateOasisEffectsForVillage(database, villageId);
  }

  return {
    affectedVillageIds: [villageId],
    affectedTileIds: [tileId],
  };
};

export const buildingDestructionResolver =
  defineEventResolver<'buildingDestruction'>(
    (database, event) => ({
      validate: () => validateDowngrade(database, event.villageId),
      duration: () => getBuildingChangeDuration(database, event, true),
    }),
    resolveBuildingDestruction,
  );
