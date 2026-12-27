import type { DbFacade } from '@pillage-first/utils/facades/database';

export const createDatabaseCache = <T>(load: (database: DbFacade) => T) => {
  const cache = new WeakMap<DbFacade, T>();

  const get = (database: DbFacade): T => {
    const cached = cache.get(database);

    if (cached !== undefined) {
      return cached;
    }

    const value = load(database);
    cache.set(database, value);

    return value;
  };

  const invalidate = (database: DbFacade) => {
    cache.delete(database);
  };

  return { get, invalidate };
};
