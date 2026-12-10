import { z } from 'zod';
import { factionSchema } from '@pillage-first/types/models/faction';
import { tribeSchema } from '@pillage-first/types/models/tribe';
import { villageSchema } from '@pillage-first/types/models/village';

// DB row shape — do not camelCase here; mapping happens in controller mappers
export const getPlayerRankingsRowSchema = z.strictObject({
  id: z.number(),
  name: z.string(),
  slug: z.string(),
  tribe: tribeSchema,
  faction: factionSchema,
  total_population: z.number(),
  village_count: z.number(),
});

export const getVillageRankingsRowSchema = z.strictObject({
  village_id: villageSchema.shape.id,
  village_name: villageSchema.shape.name,
  coordinates_x: villageSchema.shape.coordinates.shape.x,
  coordinates_y: villageSchema.shape.coordinates.shape.y,
  population: z.number(),
  player_id: villageSchema.shape.playerId,
  player_name: z.string(),
  player_slug: z.string(),
});

export const playersStatsRowSchema = z.strictObject({
  tribe: tribeSchema,
  faction: factionSchema,
  player_count: z.number(),
});

export const villagesStatsRowSchema = z.strictObject({
  tribe: tribeSchema,
  faction: factionSchema,
  village_count: z.number(),
});

export const getServerOverviewStatisticsRowSchema = z.strictObject({
  player_count: z.number(),
  village_count: z.number(),
  players_by_tribe: z.record(tribeSchema, z.number()),
  players_by_faction: z.record(factionSchema, z.number()),
  villages_by_tribe: z.record(tribeSchema, z.number()),
  villages_by_faction: z.record(factionSchema, z.number()),
});
