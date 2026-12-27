import type { EffectId } from '@pillage-first/types/models/effect';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { getEffectIds } from '../cache/effect-id-cache';
import { selectVillageEffectsByTileIdQuery } from '../queries/effect-queries';
import { apiEffectsJsonSchema } from './zod/effect-schemas';

export const getVillageEffects = (
  database: DbFacade,
  tileId: number,
  effectId: EffectId,
) => {
  return database.selectValue({
    sql: selectVillageEffectsByTileIdQuery,
    bind: {
      $effect_id: getEffectIds(database)[effectId],
      $effect_name: effectId,
      $tile_id: tileId,
    },
    schema: apiEffectsJsonSchema,
  })!;
};
