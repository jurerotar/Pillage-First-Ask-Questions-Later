import { z } from 'zod';
import { getVillageSize } from '@pillage-first/game-assets/utils/get-village-size';
import type { Server } from '@pillage-first/types/models/server';
import {
  type VillageSize,
  villageSchema,
} from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { numberSchema } from '../../utils/zod/primitive-schemas';
import { batchInsert } from './utils/batch-insert';

const VillageSelectResultRowSchema = z.strictObject({
  id: numberSchema,
  ...villageSchema.shape.coordinates.shape,
});

const villageSizeToResourceAmountMap = new Map<VillageSize, number>([
  ['xxs', 6300],
  ['xs', 6300],
  ['sm', 31_300],
  ['md', 80_000],
  ['lg', 160_000],
  ['xl', 160_000],
  ['2xl', 160_000],
  ['3xl', 160_000],
  ['4xl', 160_000],
]);

export const resourceSitesSeeder = (
  database: DbFacade,
  server: Server,
): void => {
  const results: [number, number, number, number, number, number][] = [];

  const updatedAt = Date.now();

  const villages = database.selectObjects({
    sql: `
      SELECT tiles.id, x, y
      FROM
        tiles
          INNER JOIN villages ON tiles.id = villages.tile_id;
    `,
    schema: VillageSelectResultRowSchema,
  });

  for (const { id, x, y } of villages) {
    const isStartingVillage = x === 0 && y === 0;

    if (isStartingVillage) {
      results.push([id, 750, 750, 750, 750, updatedAt]);
      continue;
    }

    const villageSize = getVillageSize(server.configuration.mapSize, x, y);

    const resourceAmount = villageSizeToResourceAmountMap.get(villageSize)!;
    const [wood, clay, iron, wheat] = [
      resourceAmount,
      resourceAmount,
      resourceAmount,
      resourceAmount,
    ];
    results.push([id, wood, clay, iron, wheat, updatedAt]);
  }

  batchInsert(
    database,
    'resource_sites',
    ['tile_id', 'wood', 'clay', 'iron', 'wheat', 'updated_at'],
    results,
  );

  database.exec({
    sql: `
      WITH oasis_resources AS (
        SELECT
          tile_id,
          CASE WHEN MAX(bonus) = 50 OR COUNT(*) = 2 THEN 2000 ELSE 1000 END AS amount
        FROM oasis
        GROUP BY tile_id
      )
      INSERT INTO resource_sites (tile_id, wood, clay, iron, wheat, updated_at)
      SELECT tile_id, amount, amount, amount, amount, $updated_at
      FROM oasis_resources;
    `,
    bind: { $updated_at: updatedAt },
  });
};
