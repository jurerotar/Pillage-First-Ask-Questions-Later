import { z } from 'zod';
import { baseEventDtoSchema } from '@pillage-first/types/dtos/event';
import { unitImprovementDtoSchema } from '@pillage-first/types/dtos/unit';
import {
  type GameEvent,
  type GameEventType,
  gameEventTypeSchema,
} from '@pillage-first/types/models/game-event';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import {
  nullableVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';

export const baseEventRowSchema = z.strictObject({
  id: baseEventDtoSchema.shape.id,
  type: gameEventTypeSchema,
  starts_at: baseEventDtoSchema.shape.startsAt,
  duration: baseEventDtoSchema.shape.duration,
  resolves_at: baseEventDtoSchema.shape.resolvesAt,
  village_id: nullableVillageIdSchema,
  meta: z.string().nullable(),
});

export const mapEventRowToTypedEvent = (
  row: z.infer<typeof baseEventRowSchema>,
) =>
  ({
    ...(row.meta === null ? {} : JSON.parse(row.meta)),
    id: row.id,
    type: row.type,
    startsAt: row.starts_at,
    duration: row.duration,
    resolvesAt: row.resolves_at,
    villageId: row.village_id,
  }) as GameEvent<GameEventType>;

export const deletedUnitImprovementEventRowSchema = z.strictObject({
  villageId: villageSchema.shape.id,
  unitId: unitIdSchema,
  level: unitImprovementDtoSchema.shape.level,
});
