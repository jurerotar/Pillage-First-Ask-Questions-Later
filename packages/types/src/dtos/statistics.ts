import { z } from 'zod';
import { villageSchema } from '@pillage-first/types/models/village';
import { factionSchema } from '../models/faction';
import { tribeSchema } from '../models/tribe';

export const playerRankingItemDtoSchema = z.strictObject({
  id: z.number(),
  name: z.string(),
  slug: z.string(),
  tribe: tribeSchema,
  faction: factionSchema,
  totalPopulation: z.number(),
  villageCount: z.number(),
});

export const villageRankingItemDtoSchema = z.strictObject({
  id: villageSchema.shape.id,
  name: villageSchema.shape.name,
  coordinates: villageSchema.shape.coordinates,
  population: z.number(),
  playerId: villageSchema.shape.playerId,
  playerName: z.string(),
  playerSlug: z.string(),
});

export const serverOverviewStatisticsDtoSchema = z.strictObject({
  playerCount: z.number(),
  villageCount: z.number(),
  playersByTribe: z.record(tribeSchema, z.number()),
  playersByFaction: z.record(factionSchema, z.number()),
  villagesByTribe: z.record(tribeSchema, z.number()),
  villagesByFaction: z.record(factionSchema, z.number()),
});
