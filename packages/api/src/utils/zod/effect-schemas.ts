import { z } from 'zod';
import { effectSchema } from '@pillage-first/types/models/effect';

export const apiEffectSchema = effectSchema.meta({ id: 'ApiEffect' });

export const apiEffectsJsonSchema = z
  .string()
  .transform((value) => JSON.parse(value))
  .pipe(z.array(apiEffectSchema));

const effectFields = apiEffectSchema.shape;
const resourceEffectRowSchema = z
  .tuple([
    effectFields.id,
    effectFields.value,
    effectFields.type,
    effectFields.scope,
    effectFields.source,
    effectFields.tileId,
    effectFields.sourceSpecifier,
  ])
  .transform(([id, value, type, scope, source, tileId, sourceSpecifier]) => ({
    id,
    value,
    type,
    scope,
    source,
    tileId,
    sourceSpecifier,
  }));

export const resourceEffectsJsonSchema = z
  .string()
  .transform((value) => JSON.parse(value))
  .pipe(z.array(resourceEffectRowSchema));
