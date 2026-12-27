import type { Server } from '@pillage-first/types/models/server';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { invalidateServer } from '../../cache/server-cache';

type TestServerConfiguration = Partial<
  Server['configuration'] & Pick<Server, 'seed' | 'createdAt'>
>;

export const setTestServerConfiguration = (
  database: DbFacade,
  config: TestServerConfiguration,
) => {
  database.exec({
    sql: `
      UPDATE servers SET
        speed = COALESCE($speed, speed),
        map_size = COALESCE($mapSize, map_size),
        culture_points_requirement_speed = COALESCE($cultureSpeed, culture_points_requirement_speed),
        seed = COALESCE($seed, seed),
        created_at = COALESCE($createdAt, created_at)
    `,
    bind: {
      $speed: config.speed ?? null,
      $mapSize: config.mapSize ?? null,
      $cultureSpeed: config.culturePointsRequirementSpeed ?? null,
      $seed: config.seed ?? null,
      $createdAt: config.createdAt ?? null,
    },
  });

  invalidateServer(database);
};
