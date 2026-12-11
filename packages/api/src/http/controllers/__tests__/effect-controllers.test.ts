import { describe, expect, test } from 'vitest';
import { prepareTestDatabase } from '@pillage-first/api/testing';
import { villageSchema } from '@pillage-first/types/models/village';
import { getTileEffects } from '../effect-controllers';
import { createControllerArgs } from './utils/controller-args';

describe('effect-controllers', () => {
  test('getTileEffects should return effects for a tile', async () => {
    using database = await prepareTestDatabase();

    // Find a village to test with
    const tileId = database.selectValue({
      sql: 'SELECT tile_id FROM villages LIMIT 1',
      schema: villageSchema.shape.tileId,
    })!;

    const effects = getTileEffects(
      database,
      createControllerArgs<'/tiles/:tileId/effects'>({
        path: { tileId },
      }),
    );

    expect(effects).toContainEqual(
      expect.objectContaining({
        id: 'woodProduction',
        scope: 'village',
        source: 'building',
        tileId,
      }),
    );
    expect(
      effects.every((effect) =>
        effect.scope === 'village' ? effect.tileId === tileId : true,
      ),
    ).toBe(true);
  });
});
