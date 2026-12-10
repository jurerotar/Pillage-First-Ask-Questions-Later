import { z } from 'zod';
import { getBuildingDefinition } from '@pillage-first/game-assets/utils/buildings';
import { buildingIdSchema } from '@pillage-first/types/models/building';
import { buildingFieldSchema } from '@pillage-first/types/models/building-field';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

export const scheduledBuildingUpgradeSchema = z.strictObject({
  id: numberSchema,
  buildingId: buildingIdSchema,
  villageId: numberSchema,
  buildingFieldId: numberSchema,
  level: numberSchema,
});

export const scheduleBuildingUpgradeSchema = z
  .strictObject({
    buildingId: buildingIdSchema,
    buildingFieldId: z.int().positive(),
    level: z.int().nonnegative(),
  })
  .refine(
    ({ buildingId, level }) =>
      level <= (getBuildingDefinition(buildingId)?.maxLevel ?? -1),
    { message: 'Building level cannot exceed max level', path: ['level'] },
  );

export const reorderScheduledBuildingUpgradesSchema = z.strictObject({
  scheduledUpgradeIds: z
    .array(z.int().positive())
    .max(5)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'Scheduled upgrade IDs must be unique',
    }),
});

export const scheduledUpgradeBuildingRowSchema = z.strictObject({
  buildingId: buildingFieldSchema.shape.buildingId,
  level: buildingFieldSchema.shape.level,
});

export const scheduledUpgradeCancellationRowSchema = z.strictObject({
  buildingId: buildingFieldSchema.shape.buildingId,
  buildingFieldId: buildingFieldSchema.shape.id,
  level: buildingFieldSchema.shape.level,
});
