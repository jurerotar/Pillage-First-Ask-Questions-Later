import { z } from 'zod';
import {
  resourceBundleSchema,
  resourcesSchema,
} from '@pillage-first/types/models/resource';
import { troopAmountsSchema } from '@pillage-first/types/models/troop';

const metadata = z.string().transform((value): unknown => JSON.parse(value));

const deliveryRow = <Type extends string, Shape extends z.ZodRawShape>(
  type: Type,
  shape: Shape,
) =>
  z
    .strictObject({
      type: z.literal(type),
      resolvesAt: z.number(),
      meta: metadata.pipe(z.object(shape)),
    })
    .transform(({ type, resolvesAt, meta }) => ({ type, resolvesAt, ...meta }));

export const storageDeliveryRowSchema = z.discriminatedUnion('type', [
  deliveryRow('gatherersHutGatheringTrip', { troops: troopAmountsSchema }),
  deliveryRow('resourceTransfer', { resources: resourcesSchema }),
  deliveryRow('troopMovementReturn', { loot: resourceBundleSchema.optional() }),
]);
