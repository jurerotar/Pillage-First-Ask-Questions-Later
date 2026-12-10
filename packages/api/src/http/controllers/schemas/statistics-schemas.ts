import { z } from 'zod';
import {
  playerRankingItemDtoSchema,
  villageRankingItemDtoSchema,
} from '@pillage-first/types/dtos/statistics';
import { factionSchema } from '@pillage-first/types/models/faction';
import { playerSchema } from '@pillage-first/types/models/player';
import { tribeSchema } from '@pillage-first/types/models/tribe';
import { villageSchema } from '@pillage-first/types/models/village';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

// DB row shape — do not camelCase here; mapping happens in controller mappers
export const getPlayerRankingsRowSchema = z.strictObject({
  id: playerSchema.shape.id,
  name: playerSchema.shape.name,
  slug: playerSchema.shape.slug,
  tribe: tribeSchema,
  faction: factionSchema,
  total_population: playerRankingItemDtoSchema.shape.totalPopulation,
  village_count: numberSchema,
});

export const getVillageRankingsRowSchema = z.strictObject({
  village_id: villageSchema.shape.id,
  village_name: villageSchema.shape.name,
  coordinates_x: villageSchema.shape.coordinates.shape.x,
  coordinates_y: villageSchema.shape.coordinates.shape.y,
  population: villageRankingItemDtoSchema.shape.population,
  player_id: villageSchema.shape.playerId,
  player_name: playerSchema.shape.name,
  player_slug: playerSchema.shape.slug,
});

export const playersStatsRowSchema = z.strictObject({
  tribe: tribeSchema,
  faction: factionSchema,
  player_count: numberSchema,
});

export const villagesStatsRowSchema = z.strictObject({
  tribe: tribeSchema,
  faction: factionSchema,
  village_count: numberSchema,
});

export const getServerOverviewStatisticsRowSchema = z.strictObject({
  player_count: numberSchema,
  village_count: numberSchema,
  players_by_tribe: z.record(tribeSchema, numberSchema),
  players_by_faction: z.record(factionSchema, numberSchema),
  villages_by_tribe: z.record(tribeSchema, numberSchema),
  villages_by_faction: z.record(factionSchema, numberSchema),
});
