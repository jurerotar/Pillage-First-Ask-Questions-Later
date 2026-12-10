import { z } from 'zod';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { villageSchema } from '@pillage-first/types/models/village';
import { coordinatesSchema } from '../models/coordinates';
import { factionSchema } from '../models/faction';
import { mapMarkerIconSchema } from '../models/map-marker';
import { resourceSchema } from '../models/resource';
import { resourceFieldCompositionSchema } from '../models/resource-field-composition';
import { oasisBonusTypeSchema } from '../models/tile';
import { tribeSchema } from '../models/tribe';
import { unitIdSchema } from '../models/unit';

export const mapOwnerDtoSchema = z.strictObject({
  id: z.number(),
  name: z.string(),
  slug: z.string(),
  tribe: tribeSchema,
  faction: factionSchema,
});

export const mapOwnerVillageDtoSchema = z.strictObject({
  id: villageSchema.shape.id,
  name: villageSchema.shape.name,
  slug: villageSchema.shape.slug,
  population: z.number(),
});

export const mapTileDtoSchema = z.discriminatedUnion('type', [
  z.strictObject({
    id: tileIdSchema,
    coordinates: coordinatesSchema,
    type: z.literal('free'),
    owner: z.union([mapOwnerDtoSchema, z.null()]),
    ownerVillage: z.union([mapOwnerVillageDtoSchema, z.null()]),
    attributes: z.strictObject({
      resourceFieldComposition: resourceFieldCompositionSchema,
    }),
  }),
  z.strictObject({
    id: tileIdSchema,
    coordinates: coordinatesSchema,
    type: z.literal('oasis'),
    owner: z.union([mapOwnerDtoSchema, z.null()]),
    ownerVillage: z.union([mapOwnerVillageDtoSchema, z.null()]),
    attributes: z.strictObject({
      oasisGraphics: z.number(),
      bonusType: oasisBonusTypeSchema,
    }),
  }),
]);

export const mapTileTroopDtoSchema = z.strictObject({
  unitId: unitIdSchema,
  amount: z.number(),
  tileId: tileIdSchema,
  sourceTileId: tileIdSchema,
});

export const mapTileOasisBonusDtoSchema = z.strictObject({
  resource: resourceSchema,
  bonus: z.number(),
});

export const mapTileWorldItemDtoSchema = z.strictObject({
  id: z.number(),
  coordinates: coordinatesSchema,
  distance: z.number(),
  amount: z.number(),
});

export const mapMarkerDtoSchema = z.strictObject({
  icon: mapMarkerIconSchema,
  tileId: tileIdSchema,
  description: z.string(),
  color: z.string().regex(/^#[\dA-Fa-f]{6}$/u, 'Expected a hex color value'),
});
