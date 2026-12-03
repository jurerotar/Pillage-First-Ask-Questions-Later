import { describe, expect, test } from 'vitest';
import { matchRoute } from '../route-matcher';

const context = { playerId: 42 };

describe(matchRoute, () => {
  test('preserves the context supplied with each request', () => {
    const url = '/me/villages?playerId=999';
    const nextContext = { playerId: 43 };
    const first = matchRoute(url, 'GET', undefined, context);
    const second = matchRoute(url, 'GET', undefined, nextContext);

    expect(first.context).toBe(context);
    expect(second.context).toBe(nextContext);
    expect(Object.keys(first.path)).toHaveLength(0);
  });

  test('casts path params using real schema (/tiles/:tileId/stationed-troops)', () => {
    // This route exists in http/api-routes.ts and has a request parameter schema.
    const result = matchRoute(
      '/tiles/123/stationed-troops',
      'GET',
      undefined,
      context,
    );

    expect(result.path.tileId).toBeTypeOf('number');
    expect(result.path.tileId).toBe(123);
  });

  test('matches routes regardless of method casing', () => {
    const result = matchRoute(
      '/tiles/123/stationed-troops',
      'get',
      undefined,
      context,
    );

    expect(result.controller.path).toBe('/tiles/:tileId/stationed-troops');
  });

  test('matches the unread report count before the report detail route', () => {
    const result = matchRoute(
      '/reports/unread-count',
      'GET',
      undefined,
      context,
    );

    expect(result.controller.path).toBe('/reports/unread-count');
  });

  test('matches body routes using real schema', () => {
    const result = matchRoute(
      '/villages/123/bookmarks/MAIN_BUILDING',
      'PATCH',
      {
        tab: 'overview',
      },
      context,
    );

    expect(result.controller.path).toBe(
      '/villages/:villageId/bookmarks/:buildingId',
    );
    expect(result.controller.method).toBe('patch');
  });

  test('matches QUERY routes with request bodies', () => {
    const body = {
      x: 0,
      y: 0,
      animalFilters: [{ animal: 'RAT', amount: 1 }],
    };

    const result = matchRoute(
      '/search/oases/by-animals',
      'QUERY',
      body,
      context,
    );

    expect(result.controller.path).toBe('/search/oases/by-animals');
    expect(result.controller.method).toBe('query');
    expect(result.body).toStrictEqual(body);
  });

  test('parses request bodies using real schema', () => {
    const result = matchRoute(
      '/villages/123/bookmarks/MAIN_BUILDING',
      'PATCH',
      {
        tab: 'overview',
      },
      context,
    );

    expect(result.body).toStrictEqual({ tab: 'overview' });
  });

  test('throws on body validation error', () => {
    expect(() =>
      matchRoute(
        '/villages/123/bookmarks/MAIN_BUILDING',
        'PATCH',
        { tab: 1 },
        context,
      ),
    ).toThrow();
  });

  test('accepts complete troop movement event bodies', () => {
    const body = {
      type: 'troopMovementAttack',
      villageId: 1,
      originTileId: 1,
      targetTileId: 2,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: 1,
          tileId: 1,
          sourceTileId: 1,
        },
      ],
    };

    const result = matchRoute('/events', 'POST', body, context);

    expect(result.body).toStrictEqual(body);
  });

  test('rejects troop movement event bodies with incomplete troops', () => {
    const body = {
      type: 'troopMovementAttack',
      villageId: 1,
      originTileId: 1,
      targetTileId: 2,
      troops: [
        {
          unitId: 'LEGIONNAIRE',
          amount: 1,
          sourceTileId: 1,
        },
      ],
    };

    expect(() => matchRoute('/events', 'POST', body, context)).toThrow();
  });

  test('matches /me as a real current-player endpoint', () => {
    const result = matchRoute('/me', 'GET', undefined, context);

    expect(result.controller.path).toBe('/me');
    expect(Object.keys(result.path)).toHaveLength(0);
  });

  test('throws on validation error', () => {
    // tileId is coerced to number, so 'not-a-number' should fail
    expect(() =>
      matchRoute(
        '/tiles/not-a-number/stationed-troops',
        'GET',
        undefined,
        context,
      ),
    ).toThrow();
  });

  test('includes raw url in result', () => {
    const url = '/tiles/123/stationed-troops?foo=bar';
    const result = matchRoute(url, 'GET', undefined, context);

    expect(result.url).toBe(url);
  });

  test('preserves repeated query params as arrays', () => {
    const result = matchRoute(
      '/tiles/123/stationed-troops?filters=adventure&filters=movement&filters=trade',
      'GET',
      undefined,
      context,
    );

    expect(result.query.filters).toStrictEqual([
      'adventure',
      'movement',
      'trade',
    ]);
  });
});
