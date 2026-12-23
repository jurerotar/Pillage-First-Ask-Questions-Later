import { z } from 'zod';
import type {
  ScheduledBuildingConstructionCancellationReason,
  ScheduledBuildingConstructionCancelledNotificationEvent,
} from '@pillage-first/types/api-events';
import type { Building } from '@pillage-first/types/models/building';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import { buildingFieldSchema } from '@pillage-first/types/models/building-field';
import type {
  ScheduledConstructionCancellationReasonDetail,
  ScheduledConstructionCancellationReport,
} from '@pillage-first/types/models/report';
import type { Village } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import type { CreateEvents } from '../http/events/resolver';
import {
  deleteScheduledBuildingUpgradeByIdQuery,
  deleteScheduledBuildingUpgradeChainQuery,
  insertScheduledBuildingUpgradeQuery,
  insertScheduledConstructionCancellationHistoryQuery,
  selectNextScheduledBuildingUpgradeQuery,
  selectScheduledBuildingUpgradesQuery,
} from '../queries/scheduled-building-upgrades-queries';
import {
  areWorkerNotificationsEnabled,
  postWorkerMessage,
} from '../worker/notification-port';
import {
  assertBuildingConstructionRequirementsAreMet,
  assessBuildingConstructionRequirements,
  getBuildingLevelChangeCost,
  hasActiveConstruction,
  removeBuildingPlaceholder,
} from './buildings';
import { insertScheduledConstructionCancellationReport } from './report';
import { calculateResourceSiteResourcesAt } from './resource-site';
import { getVillageTileId } from './village';
import { numberSchema } from './zod/primitive-schemas';

const villageBuildingLevelRowSchema = z.strictObject({
  buildingId: buildingFieldSchema.shape.buildingId,
  level: buildingFieldSchema.shape.level,
});

const scheduledBuildingUpgradeRowSchema = z.strictObject({
  id: numberSchema,
  buildingId: buildingFieldSchema.shape.buildingId,
  villageId: numberSchema,
  buildingFieldId: buildingFieldSchema.shape.id,
  level: buildingFieldSchema.shape.level,
});

export type ScheduledBuildingUpgradeRow = z.infer<
  typeof scheduledBuildingUpgradeRowSchema
>;

export const selectScheduledBuildingUpgrades = (
  database: DbFacade,
  villageId: Village['id'],
): ScheduledBuildingUpgradeRow[] =>
  database.selectObjects({
    sql: selectScheduledBuildingUpgradesQuery,
    bind: { $village_id: villageId },
    schema: scheduledBuildingUpgradeRowSchema,
  });

const selectNextScheduledBuildingUpgrade = (
  database: DbFacade,
  villageId: Village['id'],
  buildingFieldId?: BuildingField['id'],
): ScheduledBuildingUpgradeRow | undefined =>
  database.selectObject({
    sql: selectNextScheduledBuildingUpgradeQuery,
    bind: {
      $village_id: villageId,
      $building_field_id: buildingFieldId ?? null,
    },
    schema: scheduledBuildingUpgradeRowSchema,
  });

export const insertScheduledBuildingUpgrade = (
  database: DbFacade,
  args: {
    villageId: Village['id'];
    buildingId: Building['id'];
    buildingFieldId: BuildingField['id'];
    level: number;
  },
): void => {
  database.exec({
    sql: insertScheduledBuildingUpgradeQuery,
    bind: {
      $building_id: args.buildingId,
      $village_id: args.villageId,
      $building_field_id: args.buildingFieldId,
      $level: args.level,
    },
  });
};

export const removeScheduledBuildingUpgradeChain = (
  database: DbFacade,
  {
    villageId,
    buildingId,
    buildingFieldId,
    fromLevel,
  }: {
    villageId: Village['id'];
    buildingId: Building['id'];
    buildingFieldId: BuildingField['id'];
    fromLevel: number;
  },
): void => {
  database.exec({
    sql: deleteScheduledBuildingUpgradeChainQuery,
    bind: {
      $village_id: villageId,
      $building_id: buildingId,
      $building_field_id: buildingFieldId,
      $level: fromLevel,
    },
  });
};

const getScheduledConstructionCancellationReason = (
  error: unknown,
): ScheduledBuildingConstructionCancellationReason | undefined => {
  if (!(error instanceof Error)) {
    return;
  }

  if (error.message === 'Not enough resources') {
    return 'missing-resources';
  }

  if (error.message === 'Building requirements are not met') {
    return 'missing-requirements';
  }

  return;
};

const postScheduledConstructionCancelledNotification = (
  scheduledUpgrade: ScheduledBuildingUpgradeRow,
  reason: ScheduledBuildingConstructionCancellationReason,
  reasonDetail: ScheduledConstructionCancellationReasonDetail,
): void => {
  if (!areWorkerNotificationsEnabled()) {
    return;
  }

  postWorkerMessage({
    eventKey: 'scheduled-building-construction:cancelled',
    villageId: scheduledUpgrade.villageId,
    buildingId: scheduledUpgrade.buildingId,
    buildingFieldId: scheduledUpgrade.buildingFieldId,
    level: scheduledUpgrade.level,
    reason,
    reasonDetail,
  } satisfies ScheduledBuildingConstructionCancelledNotificationEvent);
};

const insertScheduledConstructionCancellationHistory = (
  database: DbFacade,
  scheduledUpgrade: ScheduledBuildingUpgradeRow,
): void => {
  database.exec({
    sql: insertScheduledConstructionCancellationHistoryQuery,
    bind: {
      $village_id: scheduledUpgrade.villageId,
      $field_id: scheduledUpgrade.buildingFieldId,
      $building_id: scheduledUpgrade.buildingId,
      $level: scheduledUpgrade.level,
    },
  });
};

const getMissingResourcesCancellationDetail = (
  database: DbFacade,
  scheduledUpgrade: ScheduledBuildingUpgradeRow,
  timestamp: number,
): Extract<
  ScheduledConstructionCancellationReasonDetail,
  { type: 'missing-resources' }
> => {
  const [woodCost, clayCost, ironCost, wheatCost] = getBuildingLevelChangeCost(
    database,
    {
      buildingId: scheduledUpgrade.buildingId,
      previousLevel: scheduledUpgrade.level - 1,
      level: scheduledUpgrade.level,
    },
  );

  const { currentWood, currentClay, currentIron, currentWheat } =
    calculateResourceSiteResourcesAt(
      database,
      getVillageTileId(database, scheduledUpgrade.villageId),
      timestamp,
    );

  return {
    type: 'missing-resources',
    missingResources: [
      Math.max(0, woodCost - currentWood),
      Math.max(0, clayCost - currentClay),
      Math.max(0, ironCost - currentIron),
      Math.max(0, wheatCost - currentWheat),
    ],
  };
};

const getMissingRequirementsCancellationDetail = (
  database: DbFacade,
  scheduledUpgrade: ScheduledBuildingUpgradeRow,
): Extract<
  ScheduledConstructionCancellationReasonDetail,
  { type: 'missing-requirements' }
> => {
  const currentLevels = database.selectObjects({
    sql: `
      SELECT
        bi.building AS buildingId,
        MAX(bf.level) AS level
      FROM
        building_fields bf
        JOIN building_ids bi ON bi.id = bf.building_id
      WHERE
        bf.village_id = $village_id
      GROUP BY bi.building;
    `,
    bind: { $village_id: scheduledUpgrade.villageId },
    schema: villageBuildingLevelRowSchema,
  });

  const currentLevelByBuildingId = new Map(
    currentLevels.map(({ buildingId, level }) => [buildingId, level]),
  );

  const { assessedRequirements } = assessBuildingConstructionRequirements(
    database,
    scheduledUpgrade.villageId,
    scheduledUpgrade.buildingId,
    {
      buildingFieldId: scheduledUpgrade.buildingFieldId,
      excludedScheduledBuildingUpgradeId: scheduledUpgrade.id,
    },
  );

  const unmetRequirements: Extract<
    ScheduledConstructionCancellationReasonDetail,
    { type: 'missing-requirements' }
  >['unmetRequirements'] = [];

  for (const requirement of assessedRequirements) {
    if (requirement.fulfilled) {
      continue;
    }

    if (requirement.type === 'or') {
      unmetRequirements.push({
        type: 'or',
        requirements: requirement.requirements.map((alternative) => ({
          buildingId: alternative.buildingId,
          requiredLevel: alternative.level,
          currentLevel:
            currentLevelByBuildingId.get(alternative.buildingId) ?? null,
        })),
      });

      continue;
    }

    if (requirement.type === 'building') {
      unmetRequirements.push({
        type: 'building',
        buildingId: requirement.buildingId,
        requiredLevel: requirement.level,
        currentLevel:
          currentLevelByBuildingId.get(requirement.buildingId) ?? null,
      });

      continue;
    }

    if (requirement.type === 'tribe') {
      unmetRequirements.push({
        type: 'tribe',
        tribe: requirement.tribe,
      });

      continue;
    }

    unmetRequirements.push({
      type: 'amount',
      amount:
        requirement.amount === Number.POSITIVE_INFINITY
          ? null
          : requirement.amount,
    });
  }

  return {
    type: 'missing-requirements',
    unmetRequirements,
  };
};

const getScheduledConstructionCancellationReasonDetail = (
  database: DbFacade,
  scheduledUpgrade: ScheduledBuildingUpgradeRow,
  reason: ScheduledBuildingConstructionCancellationReason,
  timestamp: number,
): ScheduledConstructionCancellationReport['reasonDetail'] => {
  if (reason === 'missing-resources') {
    return getMissingResourcesCancellationDetail(
      database,
      scheduledUpgrade,
      timestamp,
    );
  }

  return getMissingRequirementsCancellationDetail(database, scheduledUpgrade);
};

export const promoteNextScheduledBuildingUpgrade = (
  createEvents: CreateEvents,
  database: DbFacade,
  villageId: Village['id'],
  startsAt?: number,
  buildingFieldId?: BuildingField['id'],
): void => {
  while (true) {
    const scheduledUpgrade = selectNextScheduledBuildingUpgrade(
      database,
      villageId,
      buildingFieldId,
    );

    if (!scheduledUpgrade) {
      return;
    }

    try {
      if (scheduledUpgrade.level === 1) {
        assertBuildingConstructionRequirementsAreMet(
          database,
          villageId,
          scheduledUpgrade.buildingId,
          {
            buildingFieldId: scheduledUpgrade.buildingFieldId,
            excludedScheduledBuildingUpgradeId: scheduledUpgrade.id,
          },
        );
      }

      if (
        hasActiveConstruction(
          database,
          villageId,
          scheduledUpgrade.buildingFieldId,
        )
      ) {
        return;
      }

      // Release the scheduled slot before the resolver checks the queue limit.
      database.exec({
        sql: deleteScheduledBuildingUpgradeByIdQuery,
        bind: { $id: scheduledUpgrade.id },
      });

      createEvents<'buildingLevelChange'>(database, {
        type: 'buildingLevelChange',
        villageId,
        buildingId: scheduledUpgrade.buildingId,
        buildingFieldId: scheduledUpgrade.buildingFieldId,
        previousLevel: scheduledUpgrade.level - 1,
        level: scheduledUpgrade.level,
        startsAt,
      });
      return;
    } catch (error) {
      const cancellationReason =
        getScheduledConstructionCancellationReason(error);

      if (!cancellationReason) {
        // Event creation can fail after charging resources. Let the caller's
        // transaction roll back the charge and leave the queue available to retry.
        throw error;
      }

      removeScheduledBuildingUpgradeChain(database, {
        villageId,
        buildingId: scheduledUpgrade.buildingId,
        buildingFieldId: scheduledUpgrade.buildingFieldId,
        fromLevel: scheduledUpgrade.level,
      });

      if (scheduledUpgrade.level === 1) {
        removeBuildingPlaceholder(
          database,
          villageId,
          scheduledUpgrade.buildingFieldId,
          scheduledUpgrade.buildingId,
        );
      }

      const timestamp = startsAt ?? Date.now();
      const reasonDetail = getScheduledConstructionCancellationReasonDetail(
        database,
        scheduledUpgrade,
        cancellationReason,
        timestamp,
      );

      insertScheduledConstructionCancellationHistory(
        database,
        scheduledUpgrade,
      );
      insertScheduledConstructionCancellationReport(database, {
        villageId: scheduledUpgrade.villageId,
        timestamp,
        buildingId: scheduledUpgrade.buildingId,
        buildingFieldId: scheduledUpgrade.buildingFieldId,
        level: scheduledUpgrade.level,
        reason: cancellationReason,
        reasonDetail,
      });
      postScheduledConstructionCancelledNotification(
        scheduledUpgrade,
        cancellationReason,
        reasonDetail,
      );
    }
  }
};
