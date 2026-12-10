import { z } from 'zod';
import { coordinatesSchema } from '@pillage-first/types/models/coordinates';
import { factionSchema } from '@pillage-first/types/models/faction';
import { mapMarkerIconSchema } from '@pillage-first/types/models/map-marker';
import { playerSchema } from '@pillage-first/types/models/player';
import { resourceSchema } from '@pillage-first/types/models/resource';
import { resourceFieldCompositionSchema } from '@pillage-first/types/models/resource-field-composition';
import {
  oasisBonusTypeSchema,
  tileIdSchema,
  tileTypeSchema,
} from '@pillage-first/types/models/tile';
import { tribeSchema } from '@pillage-first/types/models/tribe';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import {
  nullableVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

export const getTilesSchema = z.strictObject({
  id: tileIdSchema,
  coordinates_x: coordinatesSchema.shape.x,
  coordinates_y: coordinatesSchema.shape.y,
  type: tileTypeSchema,

  rfc: resourceFieldCompositionSchema.nullable(),
  oasis_graphics: numberSchema.nullable(),
  oasis_bonus_type: oasisBonusTypeSchema,

  player_id: villageSchema.shape.playerId.nullable(),
  player_slug: playerSchema.shape.slug.nullable(),
  player_name: playerSchema.shape.name.nullable(),
  player_tribe: tribeSchema.nullable(),
  player_faction: factionSchema.nullable(),

  village_id: nullableVillageIdSchema,
  village_name: villageSchema.shape.name.nullable(),
  village_slug: villageSchema.shape.slug.nullable(),
  population: numberSchema.nullable(),
});

export const getTilesJsonSchema = z
  .string()
  .transform((value): unknown => JSON.parse(value))
  .pipe(z.array(z.unknown()))
  .transform((rows, context) =>
    rows.map((row, index): unknown => {
      if (!Array.isArray(row) || row.length !== 16) {
        context.addIssue({
          code: 'custom',
          path: [index],
          message: 'Expected 16 map tile columns',
        });
        return z.NEVER;
      }
      // Column order is defined by selectMapTilesQuery; validate the decoded object below.
      return {
        id: row[0],
        coordinates_x: row[1],
        coordinates_y: row[2],
        type: row[3],
        rfc: row[4],
        oasis_graphics: row[5],
        oasis_bonus_type: row[6],
        village_id: row[7],
        village_name: row[8],
        village_slug: row[9],
        player_id: row[10],
        player_slug: row[11],
        player_name: row[12],
        player_tribe: row[13],
        player_faction: row[14],
        population: row[15],
      };
    }),
  )
  .pipe(z.array(getTilesSchema));

export const getTileTroopsSchema = z.strictObject({
  unit_id: unitIdSchema,
  amount: numberSchema,
  tile_id: tileIdSchema,
  source_tile_id: tileIdSchema,
});

export const getTileOasisBonusesSchema = z.strictObject({
  resource: resourceSchema,
  bonus: numberSchema,
});

export const getMapMarkersSchema = z.strictObject({
  icon: mapMarkerIconSchema,
  tile_id: tileIdSchema,
  description: z.string(),
  color: z.string().regex(/^#[\dA-Fa-f]{6}$/u),
});
