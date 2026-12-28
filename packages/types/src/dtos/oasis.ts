import { z } from 'zod';
import { villageSchema } from '@pillage-first/types/models/village';
import { coordinatesSchema } from '../models/coordinates';
import { playerSchema } from '../models/player';
import { resourceSchema } from '../models/resource';
import { oasisBonusTypeSchema } from '../models/tile';
export const oasisDtoSchema = z.strictObject({
  id: z.number(),
  coordinates: coordinatesSchema,
  resource: resourceSchema,
  bonusType: oasisBonusTypeSchema,
});

export const occupiableOasisDtoSchema = z.strictObject({
  oasis: oasisDtoSchema,
  village: villageSchema
    .pick({ id: true, name: true, slug: true, coordinates: true })
    .nullable(),
  player: playerSchema.pick({ id: true, name: true, slug: true }).nullable(),
});
