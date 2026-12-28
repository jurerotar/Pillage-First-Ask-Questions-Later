import { z } from 'zod';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { coordinatesSchema } from '../models/coordinates';
import { resourceFieldCompositionSchema } from '../models/resource-field-composition';
import { natureUnitIdSchema } from '../models/unit';
import { villageSchema } from '../models/village';
import { oasisDtoSchema } from './oasis';

const searchOasisSchema = oasisDtoSchema
  .omit({ id: true })
  .extend({ tileId: tileIdSchema });

export const oasisByBonusSearchResultOasisDtoSchema = searchOasisSchema.extend({
  isOccupied: z.boolean(),
});

export const oasisByBonusSearchResultOwnerVillageDtoSchema = villageSchema
  .pick({ id: true, name: true, coordinates: true })
  .extend({ slug: villageSchema.shape.slug.nullable() });

export const oasisByBonusSearchResultItemDtoSchema = z.strictObject({
  tileId: tileIdSchema,
  coordinates: coordinatesSchema,
  resourceFieldComposition: resourceFieldCompositionSchema,
  ownerVillage: oasisByBonusSearchResultOwnerVillageDtoSchema.nullable(),
  nearbyOases: z.array(oasisByBonusSearchResultOasisDtoSchema),
  distance: z.number(),
});

export const oasisByAnimalsSearchResultItemDtoSchema = searchOasisSchema.extend(
  {
    animals: z.array(
      z.strictObject({
        unitId: natureUnitIdSchema,
        amount: z.number(),
      }),
    ),
    distance: z.number(),
  },
);
