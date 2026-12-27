import { z } from 'zod';
import type { RequestContext } from '@pillage-first/types/api-request';
import { apiRoutes } from './api-routes';
import { type Controller, getJsonRequestBodySchema } from './controller';
import type { createRoute } from './route';

const compiledApiRoutes: readonly ReturnType<typeof createRoute>[] = apiRoutes;

const getFirstPathSegment = (path: string) => {
  const startIndex = path.startsWith('/') ? 1 : 0;
  const endIndex = path.indexOf('/', startIndex);

  return endIndex === -1
    ? path.slice(startIndex)
    : path.slice(startIndex, endIndex);
};

const routesByMethod = new Map(
  Array.from(
    Map.groupBy(compiledApiRoutes, (route) => route.method),
    ([method, routes]) => {
      const candidates = routes.map(({ path, matcher, controller }) => {
        const segment = getFirstPathSegment(path);
        const { requestParams, requestBody } = controller.operation;

        return {
          firstSegment:
            segment.startsWith(':') || segment.startsWith('*')
              ? undefined
              : segment,
          matcher,
          controller,
          pathSchema: requestParams?.path,
          querySchema: requestParams?.query,
          bodySchema: getJsonRequestBodySchema(requestBody),
        };
      });
      const byFirstSegment = Map.groupBy(
        candidates,
        (route) => route.firstSegment,
      );
      const fallback = byFirstSegment.get(undefined);

      if (fallback) {
        // Include dynamic-first routes in each bucket in registration order.
        for (const segment of byFirstSegment.keys()) {
          if (segment !== undefined) {
            byFirstSegment.set(
              segment,
              candidates.filter(
                (route) =>
                  route.firstSegment === undefined ||
                  route.firstSegment === segment,
              ),
            );
          }
        }
      }

      return [method, { byFirstSegment, fallback }] as const;
    },
  ),
);

export const matchRoute = (
  url: string,
  method: string,
  body: unknown,
  context: RequestContext,
) => {
  const queryIndex = url.indexOf('?');
  const path = queryIndex === -1 ? url : url.slice(0, queryIndex);
  const normalizedMethod = method.toUpperCase();
  const routes = routesByMethod.get(normalizedMethod);
  const routeCandidates =
    routes?.byFirstSegment.get(getFirstPathSegment(path)) ?? routes?.fallback;

  for (const route of routeCandidates ?? []) {
    const result = route.matcher(path);

    if (!result) {
      continue;
    }

    const { params: rawPathParams } = result;

    const queryString =
      queryIndex === -1 ? undefined : url.slice(queryIndex + 1);
    const rawQuery: Record<string, string | string[]> = {};
    if (queryString) {
      for (const [key, value] of new URLSearchParams(queryString)) {
        const currentValue = rawQuery[key];
        if (currentValue === undefined) {
          rawQuery[key] = value;
        } else if (Array.isArray(currentValue)) {
          currentValue.push(value);
        } else {
          rawQuery[key] = [currentValue, value];
        }
      }
    }

    const pathParams = route.pathSchema
      ? z.parse(route.pathSchema, rawPathParams)
      : rawPathParams;

    const queryParams = route.querySchema
      ? z.parse(route.querySchema, rawQuery)
      : rawQuery;

    const parsedBody = route.bodySchema
      ? z.parse(route.bodySchema, body)
      : body;

    return {
      context,
      controller: route.controller as Controller,
      path: pathParams as Record<string, string | number>,
      query: queryParams as Record<string, string | number>,
      body: parsedBody,
      url,
    };
  }

  throw new Error(`Cannot match route ${normalizedMethod}::${url}`);
};
