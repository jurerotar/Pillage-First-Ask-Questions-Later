import { describe, expect, test } from 'vitest';
import { matchRoute } from '../route-matcher';

const context = { playerId: 42 };

describe(matchRoute, () => {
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

  test('matches the unread report count before the report detail route', () => {
    const result = matchRoute(
      '/reports/unread-count',
      'GET',
      undefined,
      context,
    );

    expect(result.controller.path).toBe('/reports/unread-count');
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
      troops: { LEGIONNAIRE: 1 },
    };

    const result = matchRoute('/events', 'POST', body, context);

    expect(result.body).toStrictEqual(body);
  });

  test('rejects troop movement event bodies with a null troop amount', () => {
    const body = {
      type: 'troopMovementAttack',
      villageId: 1,
      originTileId: 1,
      targetTileId: 2,
      troops: { LEGIONNAIRE: null },
    };

    expect(() => matchRoute('/events', 'POST', body, context)).toThrow();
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
});
