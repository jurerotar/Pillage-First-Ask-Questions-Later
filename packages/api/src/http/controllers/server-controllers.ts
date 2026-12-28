import { z } from 'zod';
import { serverSchema } from '@pillage-first/types/models/server';
import { getServer as readServer } from '../../cache/server-cache';
import { createController } from '../controller';

export const getServer = createController('/server', {
  summary: 'Get server details',
  response: serverSchema,
})(({ database }) => {
  return readServer(database);
});

export const getSerializedServerDatabase = createController(
  '/server/database',
  {
    summary: 'Serialize the active game world database',
    response: z.instanceof(Uint8Array),
  },
)(({ database }) => {
  return database.serialize();
});
