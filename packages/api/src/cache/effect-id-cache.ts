import { z } from 'zod';
import { effectIdSchema } from '@pillage-first/types/models/effect';
import { createDatabaseCache } from './create-database-cache';

const effectIdsSchema = z
  .string()
  .transform((value): unknown => JSON.parse(value))
  .pipe(z.record(effectIdSchema, z.int().positive()));

const effectIdCache = createDatabaseCache((database) => {
  const ids = database.selectValue({
    sql: 'SELECT json_group_object(effect, id) FROM effect_ids',
    schema: effectIdsSchema,
  })!;

  return Object.freeze(ids);
});

export const getEffectIds = effectIdCache.get;
