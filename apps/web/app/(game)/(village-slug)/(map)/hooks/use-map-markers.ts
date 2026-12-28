import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { use, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { MapMarker } from '@pillage-first/types/models/map-marker';
import { mapMarkersCacheKey } from 'app/(game)/constants/query-keys';
import { useGameToast } from 'app/(game)/hooks/use-game-toast';
import { ApiContext } from 'app/(game)/providers/api-context';
import { invalidateQueries } from 'app/utils/react-query';

export type MapMarkerProps = {
  mapMarkersByTileId: ReadonlyMap<MapMarker['tileId'], MapMarker>;
  createMapMarker: (marker: MapMarker) => void;
  deleteMapMarker: (marker: Pick<MapMarker, 'tileId'>) => void;
};

export const useMapMarkers = () => {
  const { t } = useTranslation();
  const gameToast = useGameToast();
  const { apiClient } = use(ApiContext);

  const { data: mapMarkers } = useSuspenseQuery<MapMarker[]>({
    queryKey: [mapMarkersCacheKey],
    queryFn: async () => {
      const { data } = await apiClient.get('/me/map-markers');

      return data;
    },
  });

  const mapMarkersByTileId = useMemo(() => {
    const markersByTileId = new Map<MapMarker['tileId'], MapMarker>();

    for (const marker of mapMarkers) {
      // Preserve the first match, as the previous array lookups did.
      if (!markersByTileId.has(marker.tileId)) {
        markersByTileId.set(marker.tileId, marker);
      }
    }

    return markersByTileId;
  }, [mapMarkers]);

  const { mutate: createMapMarker } = useMutation<
    void,
    Error,
    MapMarker,
    boolean
  >({
    onMutate: ({ tileId }) => mapMarkersByTileId.has(tileId),
    mutationFn: async ({ tileId, description, color, icon }) => {
      await apiClient.post('/me/map-markers', {
        body: { tileId, description, color, icon },
      });
    },
    onSuccess: async (_data, _vars, wasExistingMarker, context) => {
      await invalidateQueries(context, [[mapMarkersCacheKey]]);
      gameToast(
        wasExistingMarker ? 'map-marker-updated' : 'map-marker-created',
        wasExistingMarker ? t('Map marker updated') : t('Map marker created'),
        { variant: 'success' },
      );
    },
  });

  const { mutate: deleteMapMarker, isPending: isDeletingMapMarker } =
    useMutation<void, Error, Pick<MapMarker, 'tileId'>>({
      mutationFn: async ({ tileId }) => {
        await apiClient.delete('/me/map-markers/:tileId', {
          path: {
            tileId,
          },
        });
      },
      onSuccess: async (_data, _vars, _onMutateResult, context) => {
        await invalidateQueries(context, [[mapMarkersCacheKey]]);
        gameToast('map-marker-deleted', t('Map marker deleted'), {
          variant: 'success',
        });
      },
    });

  return {
    mapMarkers,
    mapMarkersByTileId,
    createMapMarker,
    deleteMapMarker,
    isDeletingMapMarker,
  };
};
