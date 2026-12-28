import { z } from 'zod';
import { villageSchema } from '@pillage-first/types/models/village';
import { factionSchema } from '../models/faction';
import { playerSchema } from '../models/player';
import { tribeSchema } from '../models/tribe';
export const playerRankingItemDtoSchema = playerSchema.extend({
  totalPopulation: z.number(),
  villageCount: z.number(),
});

export const villageRankingItemDtoSchema = z.strictObject({
  id: villageSchema.shape.id,
  name: villageSchema.shape.name,
  coordinates: villageSchema.shape.coordinates,
  population: z.number(),
  playerId: villageSchema.shape.playerId,
  playerName: playerSchema.shape.name,
  playerSlug: playerSchema.shape.slug,
});

export const serverOverviewStatisticsDtoSchema = z.strictObject({
  playerCount: z.number(),
  villageCount: z.number(),
  playersByTribe: z.record(tribeSchema, z.number()),
  playersByFaction: z.record(factionSchema, z.number()),
  villagesByTribe: z.record(tribeSchema, z.number()),
  villagesByFaction: z.record(factionSchema, z.number()),
});
