import { serverDbSchema } from '@pillage-first/types/models/server';
import { selectServerQuery } from '../queries/server-queries';
import { createDatabaseCache } from './create-database-cache';

const serverCache = createDatabaseCache((database) => {
  const server = database.selectObject({
    sql: selectServerQuery,
    schema: serverDbSchema,
  })!;

  Object.freeze(server.configuration);
  Object.freeze(server.playerConfiguration);

  return Object.freeze(server);
});

export const getServer = serverCache.get;
export const invalidateServer = serverCache.invalidate;
