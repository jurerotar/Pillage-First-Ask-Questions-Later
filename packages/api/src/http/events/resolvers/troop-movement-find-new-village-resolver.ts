import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { newVillageQuestsFactory } from '@pillage-first/game-assets/quests';
import { getBuildingDefinition } from '@pillage-first/game-assets/utils/buildings';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import { buildingFieldsFactory } from '@pillage-first/game-assets/village';
import type { Building } from '@pillage-first/types/models/building';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { troopEntries } from '@pillage-first/types/models/troop';
import { villageSchema } from '@pillage-first/types/models/village';
import {
  insertEffectQuery,
  selectWheatProductionEffectIdQuery,
  updateWheatProductionByTroopsAndTileIdEffectQuery,
} from '../../../queries/effect-queries';
import {
  insertBuildingEffectsQuery,
  insertBuildingFieldsQuery,
  insertGatherersHutExpeditionByVillageIdQuery,
  insertNewVillageQuestsQuery,
  insertResourceSiteByTileIdQuery,
  insertVillageForPlayerQuery,
  selectBuildingIdsQuery,
  selectFoundingTileIsUnoccupiedQuery,
  selectMovementTargetExistsQuery,
  selectNewVillageFoundationTileByTileIdAndPlayerIdQuery,
  selectPendingFoundingMovementQuery,
} from '../../../queries/troop-movement-queries';
import {
  calculatePlayerCulturePointsAt,
  getPlayerCulturePointsRequirementContext,
  updatePlayerCulturePointsAt,
} from '../../../utils/culture-points';
import { insertVillageFoundedReport } from '../../../utils/report';
import { updateResourceSiteResourcesAt } from '../../../utils/resource-site';
import {
  getMovementDuration,
  getTravelDuration,
  validateTroopDeparture,
} from '../../../utils/troop-movements';
import { removeTroops } from '../../../utils/troops';
import { isUnitInVillageTribe } from '../../../utils/unit-event-validation';
import { getVillagePlayerId, getVillageTileId } from '../../../utils/village';
import { buildingIdRowSchema } from '../../../utils/zod/building-schemas';
import {
  coercedBooleanSchema,
  numberSchema,
} from '../../../utils/zod/primitive-schemas';
import { newVillageFoundationTileRowSchema } from '../../../utils/zod/troop-movement-schemas';
import { defineEventResolver, type Resolver } from '../resolver';

const resolveFindNewVillageMovement: Resolver<
  GameEvent<'troopMovementFindNewVillage'>
> = (database, args) => {
  const { originTileId, targetTileId, resolvesAt, villageId } = args;

  // tileId here represents a tile_id where the new village will be founded
  const {
    id: tileId,
    resourceFieldComposition,
    tribe,
  } = database.selectObject({
    sql: selectNewVillageFoundationTileByTileIdAndPlayerIdQuery,
    bind: {
      $tile_id: targetTileId,
      $player_id: PLAYER_ID,
    },
    schema: newVillageFoundationTileRowSchema,
  })!;

  updatePlayerCulturePointsAt(database, resolvesAt, PLAYER_ID);

  // Create village with incremental slug v-{n}
  const newVillageId = database.selectValue({
    sql: insertVillageForPlayerQuery,
    bind: {
      $name: 'New village',
      $tile_id: tileId,
      $player_id: PLAYER_ID,
    },
    schema: villageSchema.shape.id,
  })!;

  database.exec({
    sql: insertGatherersHutExpeditionByVillageIdQuery,
    bind: {
      $village_id: newVillageId,
    },
  });

  const buildingIdRows = database.selectObjects({
    sql: selectBuildingIdsQuery,
    schema: buildingIdRowSchema,
  });

  const buildingIdMap = new Map<Building['id'], number>(
    buildingIdRows.map((b) => [b.building, b.id]),
  );

  const buildingFields = buildingFieldsFactory(
    'player',
    tribe,
    resourceFieldComposition,
  );

  const wheatProductionEffectId = database.selectValue({
    sql: selectWheatProductionEffectIdQuery,
    schema: numberSchema,
  })!;

  database.exec({
    sql: insertBuildingFieldsQuery,
    bind: {
      $village_id: newVillageId,
      $fields: JSON.stringify(
        buildingFields.map(({ field_id, building_id, level }) => ({
          fieldId: field_id,
          buildingId: buildingIdMap.get(building_id)!,
          level,
        })),
      ),
    },
  });

  const buildingEffects = buildingFields.flatMap(
    ({ field_id, building_id, level }) =>
      getBuildingDefinition(building_id)
        .effects(tribe)
        .map((effect) => ({
          effectId: effect.effectId,
          value: effect.valuesPerLevel[level],
          type: effect.type,
          sourceSpecifier: field_id,
        })),
  );

  database.exec({
    sql: insertBuildingEffectsQuery,
    bind: {
      $effects: JSON.stringify(buildingEffects),
      $village_id: newVillageId,
    },
  });

  // Initialize resource site for the new village (fresh-settlement baseline similar to starting village)
  database.exec({
    sql: insertResourceSiteByTileIdQuery,
    bind: { $tile_id: tileId, $updatedAt: resolvesAt },
  });

  const quests = newVillageQuestsFactory(
    newVillageId,
    tribe,
    resourceFieldComposition,
  );

  database.exec({
    sql: insertNewVillageQuestsQuery,
    bind: {
      $quests: JSON.stringify(quests.map(({ id }) => id)),
      $resolves_at: resolvesAt,
      $village_id: newVillageId,
    },
  });

  // Population effect
  database.exec({
    sql: insertEffectQuery,
    bind: {
      $effect_id: wheatProductionEffectId,
      $value: -3,
      $type: 'base',
      $scope: 'village',
      $source: 'building',
      $tile_id: tileId,
      $source_specifier: 0,
    },
  });

  // Troop wheat consumption effect
  database.exec({
    sql: insertEffectQuery,
    bind: {
      $effect_id: wheatProductionEffectId,
      $value: 0,
      $type: 'base',
      $scope: 'village',
      $source: 'troops',
      $tile_id: tileId,
      $source_specifier: 0,
    },
  });

  updateResourceSiteResourcesAt(
    database,
    getVillageTileId(database, villageId),
    resolvesAt,
  );

  // Reduce troop consumption in the source village by 3 (since 3 settlers are consumed)
  database.exec({
    sql: updateWheatProductionByTroopsAndTileIdEffectQuery,
    bind: {
      $increase_amount: -3,
      $tile_id: originTileId,
    },
  });

  insertVillageFoundedReport(database, {
    villageId,
    timestamp: resolvesAt,
    originTileId,
    targetTileId: tileId,
  });

  return {
    affectedVillageIds: [villageId, newVillageId],
    affectedTileIds: [originTileId, targetTileId],
  };
};

export const findNewVillageMovementResolver =
  defineEventResolver<'troopMovementFindNewVillage'>(
    (database, event) => ({
      validate: (now) => {
        const { targetTileId, troops, villageId } = event;

        const tileExists = database.selectValue({
          sql: selectMovementTargetExistsQuery,
          bind: { $target_tile_id: targetTileId },
          schema: coercedBooleanSchema,
        });

        const errors = tileExists ? [] : ['Target tile does not exist'];

        const isUnoccupied = database.selectValue({
          sql: selectFoundingTileIsUnoccupiedQuery,
          bind: { $target_tile_id: targetTileId },
          schema: coercedBooleanSchema,
        });

        if (!isUnoccupied) {
          errors.push('Target tile must be unoccupied');
        }

        const isSettlersAlreadyOnTheWay = database.selectValue({
          sql: selectPendingFoundingMovementQuery,
          bind: { $target_tile_id: targetTileId },
          schema: coercedBooleanSchema,
        });

        if (isSettlersAlreadyOnTheWay) {
          errors.push('Settlers are already on the way to this tile');
        }

        const entries = troopEntries(troops);
        const settlers = entries.length === 1 ? entries[0] : undefined;
        const unit = settlers && getUnitDefinition(settlers[0]);

        if (
          settlers?.[1] !== 3 ||
          unit?.tier !== 'settler' ||
          !isUnitInVillageTribe(database, villageId, unit)
        ) {
          errors.push('Exactly 3 settlers must be selected');
        }

        const playerId = getVillagePlayerId(database, villageId);

        const culturePoints = calculatePlayerCulturePointsAt(
          database,
          now,
          playerId,
        )!;

        const { nextVillageCulturePointsRequirement } =
          getPlayerCulturePointsRequirementContext(database, playerId);

        if (culturePoints < nextVillageCulturePointsRequirement) {
          errors.push(
            `Not enough culture points. ${nextVillageCulturePointsRequirement} culture points are required to found the next village.`,
          );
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
    resolveFindNewVillageMovement,
  );
