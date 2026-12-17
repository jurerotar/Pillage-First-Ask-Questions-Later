import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { use, useMemo } from 'react';
import type { z } from 'zod';
import type {
  tileSchema,
  UnoccupiedOasisTile,
} from '@pillage-first/types/models/tile';
import {
  encodeGraphicsProperty,
  tileIdToCoordinates,
} from '@pillage-first/utils/map';
import { tilesCacheKey } from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api-context';
import { useServer } from './use-server';

const useTilesQueryOptions = () => {
  const { apiClient } = use(ApiContext);

  return {
    queryKey: [tilesCacheKey],
    queryFn: async () => {
      // TODO: This query is *really* heavy.
      // What we should do is remove all the non-static parts so that this query can be permanently cached.
      const { data } = await apiClient.get('/tiles');

      return data;
    },
    staleTime: 1000,
  };
};

export const usePrefetchTiles = () => {
  const client = useQueryClient();
  const options = useTilesQueryOptions();

  return () => void client.prefetchQuery(options);
};

const useTiles = () => {
  const { data: tiles } = useSuspenseQuery(useTilesQueryOptions());

  return {
    tiles,
  };
};

export const BORDER_TILES_OASIS_VARIANTS = new Set([1, 2, 3, 4]);

const BORDER_TILES_OASIS_GRAPHICS = Array.from([
  ...BORDER_TILES_OASIS_VARIANTS,
]).map((variant) => {
  return encodeGraphicsProperty('wood', 0, 0, 0, variant);
});

const useBorderTiles = () => {
  const { tiles } = useTiles();
  const { mapSize } = useServer();

  // We only use useQuery here so we can persist this data between page changes
  const { data: borderTiles } = useSuspenseQuery({
    queryKey: ['border-tiles'],
    queryFn: () => {
      const borderTiles: UnoccupiedOasisTile[] = [];

      for (const [index, tile] of tiles.entries()) {
        if (tile !== null) {
          continue;
        }

        const borderTile = {
          id: index + 1,
          coordinates: tileIdToCoordinates(index + 1, mapSize),
          type: 'oasis',
          attributes: {
            oasisGraphics: BORDER_TILES_OASIS_GRAPHICS[index % 4],
            bonusType: null,
          },
          owner: null,
          ownerVillage: null,
        } satisfies UnoccupiedOasisTile;

        borderTiles.push(borderTile);
      }

      return borderTiles;
    },
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  });

  return {
    borderTiles,
  };
};

export const useMap = () => {
  const { tiles } = useTiles();
  const { borderTiles } = useBorderTiles();

  const map = useMemo(() => {
    const completeTiles = new Array<z.infer<typeof tileSchema>>(tiles.length);

    let borderTileIndex = 0;

    for (const [index, tile] of tiles.entries()) {
      if (tile === null) {
        completeTiles[index] = borderTiles[borderTileIndex];

        borderTileIndex += 1;
        continue;
      }

      completeTiles[index] = tile;
    }

    return completeTiles;
  }, [tiles, borderTiles]);

  return {
    map,
  };
};
