import type { prepareTestDatabase } from '@pillage-first/api/testing';
import { resourcesSchema } from '@pillage-first/types/models/resource';

export const NOW = 1_000_000;

export const getVillageResources = (
  database: Awaited<ReturnType<typeof prepareTestDatabase>>,
  tileId: number,
) =>
  database.selectObject({
    sql: 'SELECT wood, clay, iron, wheat FROM resource_sites WHERE tile_id = $tile_id;',
    bind: { $tile_id: tileId },
    schema: resourcesSchema,
  })!;
