import { match } from 'path-to-regexp';
import type { Controller } from './controller';

type RouteController = ((...args: never[]) => unknown) &
  Pick<Controller, 'path' | 'method' | 'operation'>;

export const createRoute = <T extends RouteController>(controller: T) => ({
  path: controller.path,
  method: controller.method.toUpperCase(),
  controller,
  matcher: match(controller.path, { decode: false }),
});
