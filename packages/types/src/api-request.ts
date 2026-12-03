import type { Player } from './models/player';

export type RequestContext = {
  readonly playerId: Player['id'];
};

export type ApiWorkerRequest = {
  type: 'WORKER_MESSAGE';
  url: string;
  method: string;
  body?: unknown;
  context: RequestContext;
};
