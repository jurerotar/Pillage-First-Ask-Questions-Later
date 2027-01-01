import { useWindowEvent } from '@mantine/hooks';
import {
  Suspense,
  type UIEvent,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useSearchParams } from 'react-router';
import type { ITooltip as ReactTooltipProps } from 'react-tooltip';
import {
  Grid,
  type GridImperativeAPI,
  List,
  type ListImperativeAPI,
} from 'react-window';
import type { Coordinates } from '@pillage-first/types/models/coordinates';
import type { Tile } from '@pillage-first/types/models/tile';
import { isOasisTile, isOccupiableTile } from '@pillage-first/utils/guards/map';
import type { Route } from '@react-router/types/app/(game)/(...village-slug)/(map)/+types/page';
import { Cell } from 'app/(game)/(...village-slug)/(map)/components/cell';
import { MapFilters } from 'app/(game)/(...village-slug)/(map)/components/map-filters';
import {
  MapOverview,
  type MapOverviewLayout,
} from 'app/(game)/(...village-slug)/(map)/components/map-overview';
import {
  MapRulerCell,
  MapRulerGridCell,
} from 'app/(game)/(...village-slug)/(map)/components/map-ruler-cell';
import {
  type MapSendResourcesAction,
  MapSendResourcesModal,
} from 'app/(game)/(...village-slug)/(map)/components/map-send-resources-modal';
import {
  type MapSendTroopsAction,
  MapSendTroopsModal,
} from 'app/(game)/(...village-slug)/(map)/components/map-send-troops-modal';
import { useMapFilters } from 'app/(game)/(...village-slug)/(map)/hooks/use-map-filters';
import { useMapMarkers } from 'app/(game)/(...village-slug)/(map)/hooks/use-map-markers';
import {
  MAGNIFICATION_LEVELS,
  MapContext,
} from 'app/(game)/(...village-slug)/(map)/providers/map-context';
import { MapProvider } from 'app/(game)/(...village-slug)/(map)/providers/map-provider';
import { defaultBattleTypes } from 'app/(game)/(...village-slug)/features/send-troops/utils/attack-raid-form';
import { defaultReinforcementActions } from 'app/(game)/(...village-slug)/features/send-troops/utils/schema';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useMap } from 'app/(game)/(...village-slug)/hooks/use-map';
import { useReputations } from 'app/(game)/(...village-slug)/hooks/use-reputations';
import { GameLayoutContext } from 'app/(game)/(...village-slug)/providers/game-layout-context';
import { usePreferences } from 'app/(game)/hooks/use-preferences';
import { PageContents } from 'app/components/page-contents';
import { Tooltip } from 'app/components/tooltip';
import { Dialog, DialogContent } from 'app/components/ui/dialog';
import { Skeleton } from 'app/components/ui/skeleton';
import { useDialog } from 'app/hooks/use-dialog';
import { useMediaQuery } from 'app/hooks/use-media-query';
import { useWindowSize } from 'app/hooks/use-window-size';
import { lazyWithRetry } from 'app/utils/imports';
import { MapCoordinates } from './components/map-coordinates';
import { TileDialogHeader } from './components/tile-dialog-header';
import { TileTooltip } from './components/tile-tooltip';

const TileDialog = lazyWithRetry(async () => ({
  default: (
    await import('app/(game)/(...village-slug)/(map)/components/tile-modal')
  ).TileDialog,
}));

// Height/width of ruler on the left-bottom.
const RULER_SIZE = 20;
const DRAG_CLICK_THRESHOLD = 3;
// The resources cover the top of the map
const DESKTOP_OVERVIEW_TOP_MARGIN = 72;
const OVERVIEW_MARGIN = 8;
// Trackpads send many wheel events per gesture
const WHEEL_ZOOM_COOLDOWN = 120;
const DESKTOP_MAP_CHROME_HEIGHT = 80;
const MOBILE_BOTTOM_NAVIGATION_HEIGHT = 90;
const MOBILE_EXPANDED_TOP_HEADER_HEIGHT = 123;
const MOBILE_COMPACT_TOP_HEADER_HEIGHT = 107;

const TileDialogSkeleton = () => (
  <div
    aria-busy="true"
    className="flex flex-col gap-5"
  >
    <div className="flex gap-1">
      <Skeleton className="h-9 w-20" />
      <Skeleton className="h-9 w-24" />
      <Skeleton className="h-9 w-24" />
    </div>
    <div className="flex flex-col gap-2">
      <Skeleton className="h-3 w-11/12" />
      <Skeleton className="h-3 w-2/3" />
    </div>
    <div className="flex flex-col gap-3">
      <Skeleton className="h-4 w-16" />
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-4 w-28" />
    </div>
  </div>
);

const MapPageContents = () => {
  const [searchParams] = useSearchParams();
  const {
    isOpen: isTileModalOpened,
    openModal,
    closeModal: closeTileModal,
    data,
  } = useDialog<Tile>();
  const {
    isOpen: isSendTroopsModalOpen,
    openModal: openSendTroopsModal,
    closeModal: closeSendTroopsModal,
    data: sendTroopsModalData,
  } = useDialog<MapSendTroopsAction>();
  const {
    isOpen: isSendResourcesModalOpen,
    openModal: openSendResourcesModal,
    closeModal: closeSendResourcesModal,
    data: sendResourcesModalData,
  } = useDialog<MapSendResourcesAction>();
  const { map } = useMap();
  const { height, width } = useWindowSize();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
  const { areMobileDetailsVisible } = use(GameLayoutContext);
  const { mapFilters } = useMapFilters();
  const { mapMarkersByTileId, createMapMarker, deleteMapMarker } =
    useMapMarkers();
  const {
    gridSize,
    tileSize,
    magnification,
    increaseMagnification,
    decreaseMagnification,
    MAX_MAGNIFICATION,
    MIN_MAGNIFICATION,
  } = use(MapContext);
  // The lowest zoom level shows the whole map
  const isOverview = magnification === MIN_MAGNIFICATION;
  const { currentVillage } = useCurrentVillage();
  const location = useLocation();
  const { preferences } = usePreferences();
  const { getReputation } = useReputations();

  const { x, y } = currentVillage.coordinates;

  const startingX = Number.parseInt(searchParams.get('x') ?? `${x}`, 10);
  const startingY = Number.parseInt(searchParams.get('y') ?? `${y}`, 10);

  const [mapGrid, setMapGrid] = useState<GridImperativeAPI | null>(null);

  const [leftMapRuler, setLeftMapRuler] = useState<ListImperativeAPI | null>(
    null,
  );
  const [bottomMapRuler, setBottomMapRuler] =
    useState<GridImperativeAPI | null>(null);

  const topHeaderHeight = areMobileDetailsVisible
    ? MOBILE_EXPANDED_TOP_HEADER_HEIGHT
    : MOBILE_COMPACT_TOP_HEADER_HEIGHT;
  const mobileMapChromeHeight =
    topHeaderHeight + MOBILE_BOTTOM_NAVIGATION_HEIGHT;
  const mapHeight = isWiderThanLg
    ? height - DESKTOP_MAP_CHROME_HEIGHT
    : height - mobileMapChromeHeight;

  const overviewLayout = useMemo<MapOverviewLayout>(() => {
    const top = isWiderThanLg ? DESKTOP_OVERVIEW_TOP_MARGIN : OVERVIEW_MARGIN;
    const availableHeight = mapHeight - top - OVERVIEW_MARGIN;

    return {
      tileSize: Math.min(width, availableHeight) / gridSize,
      center: { x: width / 2, y: top + availableHeight / 2 },
    };
  }, [isWiderThanLg, mapHeight, width, gridSize]);

  const sceneRef = useRef<HTMLElement>(null);
  const isScrolling = useRef<boolean>(false);
  const [isDragScrolling, setIsDragScrolling] = useState<boolean>(false);
  const didDragScroll = useRef<boolean>(false);
  const dragScrollFrame = useRef<number | null>(null);
  const pendingDragScroll = useRef<Coordinates | null>(null);
  const currentCenterTile = useRef<Coordinates>({
    x: startingX,
    y: startingY,
  });
  const lastWheelZoomAt = useRef<number>(0);
  const mouseDownPosition = useRef<Coordinates>({
    x: 0,
    y: 0,
  });

  const fixedGridData = useMemo(() => {
    return {
      map,
      gridSize,
      mapFilters,
      magnification,
      preferences,
      getReputation,
      mapMarkersByTileId,
      createMapMarker,
      deleteMapMarker,
      onClick: (tileId: number) => {
        if (didDragScroll.current) {
          didDragScroll.current = false;
          return;
        }

        const tile = map[tileId - 1];

        openModal(tile);
      },
    };
  }, [
    map,
    mapFilters,
    gridSize,
    magnification,
    openModal,
    preferences,
    getReputation,
    mapMarkersByTileId,
    createMapMarker,
    deleteMapMarker,
  ]);

  const openMapSendTroopsModal = useCallback(
    (action: MapSendTroopsAction) => {
      closeTileModal();
      openSendTroopsModal(action);
    },
    [closeTileModal, openSendTroopsModal],
  );

  const openMapSendResourcesModal = useCallback(
    (action: MapSendResourcesAction) => {
      closeTileModal();
      openSendResourcesModal(action);
    },
    [closeTileModal, openSendResourcesModal],
  );

  useEffect(() => {
    const node = mapGrid?.element;
    if (!node) {
      return;
    }

    const controller = new AbortController();

    const handleMouseDown = (event: MouseEvent) => {
      event.preventDefault();

      const { clientX, clientY } = event;

      mouseDownPosition.current = {
        x: clientX,
        y: clientY,
      };
      pendingDragScroll.current = null;
      didDragScroll.current = false;

      isScrolling.current = true;
      setIsDragScrolling(true);
    };

    node.addEventListener('mousedown', handleMouseDown, {
      signal: controller.signal,
      passive: false,
    });

    return () => {
      controller.abort();
    };
  }, [mapGrid]);

  /** Zooms by one level, while keeping the tile at this position in place. */
  const zoomAt = useCallback(
    (direction: 'in' | 'out', clientX: number, clientY: number) => {
      const scene = sceneRef.current;

      if (!scene) {
        return;
      }

      const isZoomingIn = direction === 'in';
      const nextMagnification =
        MAGNIFICATION_LEVELS[
          MAGNIFICATION_LEVELS.indexOf(magnification) + (isZoomingIn ? 1 : -1)
        ];

      // The whole map is always centered
      if (nextMagnification > MIN_MAGNIFICATION) {
        const { left, top } = scene.getBoundingClientRect();
        const offsetX = clientX - left;
        const offsetY = clientY - top;
        const nextTileSize = (tileSize / magnification) * nextMagnification;

        const from = isOverview
          ? { ...overviewLayout, tile: { x: 0, y: 0 } }
          : {
              tileSize,
              center: { x: width / 2, y: mapHeight / 2 },
              tile: currentCenterTile.current,
            };
        const limit = gridSize / 2;
        const clamp = (value: number) =>
          Math.max(-limit, Math.min(limit, value));

        const tileX = clamp(
          from.tile.x + (offsetX - from.center.x) / from.tileSize,
        );
        const tileY = clamp(
          from.tile.y - (offsetY - from.center.y) / from.tileSize,
        );

        currentCenterTile.current = {
          x: tileX - (offsetX - width / 2) / nextTileSize,
          y: tileY + (offsetY - mapHeight / 2) / nextTileSize,
        };
      }

      if (isZoomingIn) {
        increaseMagnification();
      } else {
        decreaseMagnification();
      }
    },
    [
      magnification,
      tileSize,
      width,
      mapHeight,
      gridSize,
      isOverview,
      overviewLayout,
      increaseMagnification,
      decreaseMagnification,
      MIN_MAGNIFICATION,
    ],
  );

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) {
      return;
    }

    const controller = new AbortController();

    const handleWheel = (event: WheelEvent) => {
      const { clientX, clientY, deltaX, deltaY, target, timeStamp } = event;

      const isAboveMap =
        target instanceof Element &&
        target.closest('[data-tile-id], [data-testid="map-overview"]') !== null;

      if (!isAboveMap || Math.abs(deltaY) <= Math.abs(deltaX)) {
        return;
      }

      event.preventDefault();

      const isZoomingIn = deltaY < 0;
      const isAtLimit = isZoomingIn
        ? magnification === MAX_MAGNIFICATION
        : magnification === MIN_MAGNIFICATION;

      if (
        isAtLimit ||
        isScrolling.current ||
        timeStamp - lastWheelZoomAt.current < WHEEL_ZOOM_COOLDOWN
      ) {
        return;
      }

      lastWheelZoomAt.current = timeStamp;
      zoomAt(isZoomingIn ? 'in' : 'out', clientX, clientY);
    };

    scene.addEventListener('wheel', handleWheel, {
      signal: controller.signal,
      passive: false,
    });

    return () => {
      controller.abort();
    };
  }, [magnification, zoomAt, MAX_MAGNIFICATION, MIN_MAGNIFICATION]);

  const syncRulers = useCallback(
    (scrollX: number, scrollY: number) => {
      bottomMapRuler?.element?.scrollTo({
        left: scrollX,
      });
      leftMapRuler?.element?.scrollTo({
        top: scrollY,
      });
    },
    [bottomMapRuler, leftMapRuler],
  );

  useWindowEvent('mousemove', ({ clientX, clientY }) => {
    const node = mapGrid?.element;

    if (!isScrolling.current || !node) {
      return;
    }

    const deltaX = clientX - mouseDownPosition.current.x;
    const deltaY = clientY - mouseDownPosition.current.y;

    if (
      Math.abs(deltaX) > DRAG_CLICK_THRESHOLD ||
      Math.abs(deltaY) > DRAG_CLICK_THRESHOLD
    ) {
      didDragScroll.current = true;
    }

    mouseDownPosition.current = {
      x: clientX,
      y: clientY,
    };

    const currentScroll = pendingDragScroll.current ?? {
      x: node.scrollLeft,
      y: node.scrollTop,
    };

    pendingDragScroll.current = {
      x: currentScroll.x - deltaX,
      y: currentScroll.y - deltaY,
    };

    if (dragScrollFrame.current !== null) {
      return;
    }

    dragScrollFrame.current = window.requestAnimationFrame(() => {
      dragScrollFrame.current = null;

      const nextScroll = pendingDragScroll.current;
      if (!nextScroll) {
        return;
      }

      pendingDragScroll.current = null;
      node.scrollLeft = nextScroll.x;
      node.scrollTop = nextScroll.y;
      syncRulers(nextScroll.x, nextScroll.y);
    });
  });

  const updateCurrentCenterTile = useCallback(
    (scrollX: number, scrollY: number) => {
      currentCenterTile.current.x =
        (scrollX + width / 2) / tileSize - gridSize / 2;
      currentCenterTile.current.y =
        gridSize / 2 - (scrollY + mapHeight / 2) / tileSize;
    },
    [tileSize, gridSize, width, mapHeight],
  );

  useWindowEvent('mouseup', () => {
    const node = mapGrid?.element;

    if (node && pendingDragScroll.current) {
      node.scrollLeft = pendingDragScroll.current.x;
      node.scrollTop = pendingDragScroll.current.y;
      syncRulers(pendingDragScroll.current.x, pendingDragScroll.current.y);
      pendingDragScroll.current = null;
    }

    if (dragScrollFrame.current !== null) {
      window.cancelAnimationFrame(dragScrollFrame.current);
      dragScrollFrame.current = null;
    }

    isScrolling.current = false;
    setIsDragScrolling(false);

    if (node) {
      updateCurrentCenterTile(node.scrollLeft, node.scrollTop);
    }
  });

  const scrollLeft = (tileX: number) => {
    return tileSize * (tileX + gridSize / 2) - width / 2;
  };

  const scrollTop = (tileY: number) => {
    return tileSize * (-tileY + gridSize / 2) - mapHeight / 2;
  };

  const offsetX = scrollLeft(currentCenterTile.current.x);
  const offsetY = scrollTop(currentCenterTile.current.y);

  const syncScroll = useCallback(
    (scrollX: number, scrollY: number, behavior: ScrollBehavior = 'auto') => {
      mapGrid?.element?.scrollTo({
        left: scrollX,
        top: scrollY,
        behavior,
      });
      leftMapRuler?.element?.scrollTo({
        top: scrollY,
        behavior,
      });
      bottomMapRuler?.element?.scrollTo({
        left: scrollX,
        behavior,
      });
    },
    [bottomMapRuler, leftMapRuler, mapGrid],
  );

  const onScroll = useCallback(
    (event: UIEvent<HTMLDivElement>) => {
      const { scrollTop, scrollLeft } = event.currentTarget;

      if (isScrolling.current) {
        return;
      }

      syncRulers(scrollLeft, scrollTop);
      updateCurrentCenterTile(scrollLeft, scrollTop);
    },
    [syncRulers, updateCurrentCenterTile],
  );

  const isInitialRender = useRef<boolean>(true);

  useLayoutEffect(() => {
    syncScroll(offsetX, offsetY);
  }, [offsetX, offsetY, syncScroll]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: We intentionally only want to react on location.key and nothing else
  useEffect(() => {
    if (isInitialRender.current) {
      isInitialRender.current = false;
      return;
    }

    const scrollX = scrollLeft(startingX);
    const scrollY = scrollTop(startingY);

    syncScroll(scrollX, scrollY, 'smooth');

    currentCenterTile.current = { x: startingX, y: startingY };

    // Links to a tile should show it up close
    if (isOverview && searchParams.has('x')) {
      increaseMagnification();
    }
  }, [location.key]);

  const centerMap = ({ x, y }: Coordinates) => {
    if (isOverview) {
      currentCenterTile.current = { x, y };
      increaseMagnification();
      return;
    }

    syncScroll(scrollLeft(x), scrollTop(y), 'smooth');
  };

  const renderTooltip = useCallback(
    ({
      activeAnchor,
    }: Parameters<NonNullable<ReactTooltipProps['render']>>[0]) => {
      const tileIdAttr = activeAnchor?.getAttribute('data-tile-id');

      if (!tileIdAttr) {
        return null;
      }

      const tileId = Number.parseInt(tileIdAttr, 10);

      if (!tileId) {
        return null;
      }

      const tile = map[tileId - 1];
      const mapMarker = mapMarkersByTileId.get(tileId);

      return (
        <Suspense fallback={null}>
          <TileTooltip
            mapMarker={mapMarker}
            tile={tile}
          />
        </Suspense>
      );
    },
    [map, mapMarkersByTileId],
  );

  return (
    <main
      ref={sceneRef}
      className="relative overflow-x-hidden overflow-y-hidden scrollbar-hidden"
    >
      <Dialog
        open={isTileModalOpened}
        onOpenChange={(open) => !open && closeTileModal()}
      >
        {data && (isOasisTile(data) || isOccupiableTile(data)) && (
          <DialogContent aria-describedby={undefined}>
            <TileDialogHeader tile={data} />
            <Suspense fallback={<TileDialogSkeleton />}>
              <TileDialog
                onCenterMap={(coordinates) => {
                  closeTileModal();
                  centerMap(coordinates);
                }}
                createMapMarker={(marker) => {
                  createMapMarker(marker, { onSuccess: closeTileModal });
                }}
                deleteMapMarker={deleteMapMarker}
                mapMarkersByTileId={mapMarkersByTileId}
                tile={data}
                onAttackOrRaid={(tile) => {
                  const isOasis = tile.type === 'oasis';

                  openMapSendTroopsModal({
                    mode: 'attack-or-raid',
                    allowedBattleTypes: isOasis
                      ? ['troopMovementRaid']
                      : defaultBattleTypes,
                    tile,
                  });
                }}
                onFoundNewVillage={(tile) => {
                  openMapSendTroopsModal({
                    mode: 'found-new-village',
                    tile,
                  });
                }}
                onReinforceVillage={(tile) => {
                  openMapSendTroopsModal({
                    mode: 'reinforcement',
                    allowedActions:
                      tile.type === 'oasis'
                        ? ['reinforcement']
                        : defaultReinforcementActions,
                    targetSelector:
                      tile.type === 'oasis' ? 'coordinates' : 'playerVillage',
                    tile,
                  });
                }}
                onSendResources={(tile) => {
                  openMapSendResourcesModal({ tile });
                }}
              />
            </Suspense>
          </DialogContent>
        )}
      </Dialog>
      <MapSendTroopsModal
        action={sendTroopsModalData}
        isOpen={isSendTroopsModalOpen}
        onClose={closeSendTroopsModal}
      />
      <MapSendResourcesModal
        action={sendResourcesModalData}
        isOpen={isSendResourcesModalOpen}
        onClose={closeSendResourcesModal}
      />
      <Tooltip
        anchorSelect="[data-tile-id]"
        className="text-xs!"
        closeEvents={{
          mouseleave: true,
        }}
        hidden={
          !isWiderThanLg ||
          !mapFilters.shouldShowTileTooltips ||
          isTileModalOpened ||
          isDragScrolling
        }
        render={renderTooltip}
      />
      {isOverview ? (
        <MapOverview
          map={map}
          width={width}
          height={mapHeight}
          layout={overviewLayout}
          village={currentVillage.coordinates}
          mapMarkersByTileId={mapMarkersByTileId}
          shouldShowFactionReputation={mapFilters.shouldShowFactionReputation}
          getReputation={getReputation}
          onSelect={(clientX, clientY) => zoomAt('in', clientX, clientY)}
        />
      ) : (
        <>
          <Grid
            key={tileSize}
            className="scrollbar-hidden bg-[#8EBF64] transition-[height] duration-300 ease-out lg:transition-none"
            gridRef={setMapGrid}
            columnCount={gridSize}
            columnWidth={tileSize}
            rowCount={gridSize}
            rowHeight={tileSize}
            style={{
              height: mapHeight,
              width,
            }}
            cellComponent={Cell}
            cellProps={fixedGridData}
            onScroll={onScroll}
            overscanCount={isDragScrolling ? 0 : 1}
          />
          {/* Y-axis ruler */}
          <div className="absolute left-0 top-0 non-selectable pointer-events-none">
            <List
              className="scrollbar-hidden transition-[height] duration-300 ease-out lg:transition-none"
              listRef={setLeftMapRuler}
              rowHeight={tileSize}
              rowCount={gridSize}
              style={{
                height: mapHeight,
                width: RULER_SIZE,
              }}
              rowComponent={MapRulerCell}
              rowProps={{
                layout: 'vertical',
              }}
              overscanCount={1}
            />
          </div>
          {/* X-axis ruler */}
          <div className="absolute bottom-0 left-0 non-selectable pointer-events-none">
            <Grid
              className="scrollbar-hidden will-change-scroll"
              gridRef={setBottomMapRuler}
              columnWidth={tileSize}
              columnCount={gridSize}
              rowHeight={RULER_SIZE}
              rowCount={1}
              style={{
                height: RULER_SIZE,
                width: width - RULER_SIZE,
              }}
              cellComponent={MapRulerGridCell}
              cellProps={{
                layout: 'horizontal',
              }}
              overscanCount={1}
            />
          </div>
        </>
      )}
      <MapCoordinates
        grid={isOverview ? null : (mapGrid?.element ?? null)}
        initialCenter={{ x: startingX, y: startingY }}
        village={currentVillage.coordinates}
        onJump={centerMap}
      />
      <MapFilters />
    </main>
  );
};

const MapPage = ({ params }: Route.ComponentProps) => {
  const { serverSlug, villageSlug } = params;

  const { t } = useTranslation();

  const title = `${t('Map')} | Pillage First! - ${serverSlug} - ${villageSlug}`;

  return (
    <PageContents>
      <title>{title}</title>
      <MapProvider>
        <MapPageContents />
      </MapProvider>
    </PageContents>
  );
};

export default MapPage;
