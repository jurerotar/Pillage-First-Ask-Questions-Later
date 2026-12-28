import { z } from 'zod';
import { coordinatesSchema } from '../models/coordinates';
import { playerSchema } from '../models/player';
import { resourceSchema } from '../models/resource';
import { baseOasisTileSchema, baseOccupiableTileSchema } from '../models/tile';
import { villageSchema } from '../models/village';

export const mapOwnerVillageDtoSchema = villageSchema
  .pick({
    id: true,
    name: true,
    slug: true,
  })
  .extend({ population: z.number() });

const ownership = {
  owner: z.union([playerSchema, z.null()]),
  ownerVillage: z.union([mapOwnerVillageDtoSchema, z.null()]),
};

export const mapTileDtoSchema = z.discriminatedUnion('type', [
  baseOccupiableTileSchema.extend(ownership),
  baseOasisTileSchema.extend(ownership),
]);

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
