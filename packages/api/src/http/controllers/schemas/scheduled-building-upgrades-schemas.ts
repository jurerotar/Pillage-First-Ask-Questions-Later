import { z } from 'zod';
import { getBuildingDefinition } from '@pillage-first/game-assets/utils/buildings';
import { scheduledBuildingUpgradeSchema } from '@pillage-first/types/dtos/village';

export { buildingLevelSchema as scheduledUpgradeBuildingRowSchema } from '@pillage-first/types/models/building-field';
export { scheduledBuildingUpgradeSchema };

export const scheduleBuildingUpgradeSchema = z
  .strictObject({
    buildingId: scheduledBuildingUpgradeSchema.shape.buildingId,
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

export const scheduledUpgradeCancellationRowSchema =
  scheduledBuildingUpgradeSchema.pick({
    buildingId: true,
    buildingFieldId: true,
    level: true,
  });
