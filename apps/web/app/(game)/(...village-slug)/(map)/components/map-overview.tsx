import { type MouseEvent, use, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { Coordinates } from '@pillage-first/types/models/coordinates';
import type { MapMarker } from '@pillage-first/types/models/map-marker';
import type { Reputation } from '@pillage-first/types/models/reputation';
import type { Resource } from '@pillage-first/types/models/resource';
import { decodeGraphicsProperty } from '@pillage-first/utils/map';
import { MapContext } from 'app/(game)/(...village-slug)/(map)/providers/map-context';
import {
  BORDER_TILES_OASIS_VARIANTS,
  type useMap,
} from 'app/(game)/(...village-slug)/hooks/use-map';
import type { useReputations } from 'app/(game)/(...village-slug)/hooks/use-reputations';

const BORDER_COLOR = '#2f5a2c';
const LAND_COLOR = '#8EBF64';
const NEUTRAL_VILLAGE_COLOR = '#4b5563';
const GRID_COLOR = 'rgba(55, 80, 40, 0.28)';
// Smaller tiles have no room for a grid and outlined villages
const MIN_DETAILED_TILE_SIZE = 6;
const OUTLINE_COLOR = '#1f2937';

const oasisColors: Record<Resource, string> = {
  wood: '#6aa550',
  clay: '#c69a6b',
  iron: '#a3b3b5',
  wheat: '#e3d36a',
};

// Same colors as $factionReputationColors
const reputationColors: Record<
  Reputation['reputationLevel'] | 'player',
  string
> = {
  player: '#4338CA',
  ecstatic: '#16A34A',
  honored: '#22C55E',
  respected: '#34D399',
  friendly: '#8CEBAF',
  neutral: '#FBBF24',
  unfriendly: '#FB923C',
  hostile: '#F04438',
  hated: '#DC2626',
};

export type MapOverviewLayout = {
  tileSize: number;
  /** Middle of the map, in pixels from the top left corner of the scene. */
  center: Coordinates;
};

type MapOverviewProps = {
  map: ReturnType<typeof useMap>['map'];
  width: number;
  height: number;
  layout: MapOverviewLayout;
  village: Coordinates;
  mapMarkersByTileId: ReadonlyMap<MapMarker['tileId'], MapMarker>;
  shouldShowFactionReputation: boolean;
  getReputation: ReturnType<typeof useReputations>['getReputation'];
  onSelect: (clientX: number, clientY: number) => void;
};

/** The whole map at once. Drawn on a canvas, as it has up to 93 000 tiles. */
export const MapOverview = ({
  map,
  width,
  height,
  layout,
  village,
  mapMarkersByTileId,
  shouldShowFactionReputation,
  getReputation,
  onSelect,
}: MapOverviewProps) => {
  const { t } = useTranslation();
  const { gridSize } = use(MapContext);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const { tileSize, center } = layout;

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');

    if (!canvas || !context) {
      return;
    }

    const pixelRatio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.scale(pixelRatio, pixelRatio);

    const toX = (x: number) => center.x + x * tileSize;
    const toY = (y: number) => center.y - y * tileSize;

    const drawDot = (
      { x, y }: Coordinates,
      radius: number,
      color: string,
      outlineWidth: number,
    ) => {
      context.beginPath();
      context.arc(toX(x), toY(y), radius, 0, Math.PI * 2);
      context.fillStyle = color;
      context.fill();
      context.lineWidth = outlineWidth;
      context.strokeStyle = OUTLINE_COLOR;
      context.stroke();
    };

    context.fillStyle = BORDER_COLOR;
    context.fillRect(0, 0, width, height);

    // Slightly bigger than the playable tiles, so that the edge of the map is round
    const landRadius = ((gridSize - 5) / 2 + 0.75) * tileSize;
    context.beginPath();
    context.arc(center.x, center.y, landRadius, 0, Math.PI * 2);
    context.fillStyle = LAND_COLOR;
    context.fill();
    context.lineWidth = Math.max(2, tileSize / 3);
    context.strokeStyle = OUTLINE_COLOR;
    context.stroke();

    const villages: typeof map = [];

    for (const tile of map) {
      if (tile.type === 'free') {
        if (tile.owner !== null) {
          villages.push(tile);
        }
        continue;
      }

      const { bonusType, oasisGraphics } = tile.attributes;

      if (
        bonusType === null &&
        BORDER_TILES_OASIS_VARIANTS.has(oasisGraphics)
      ) {
        continue;
      }

      const { x, y } = tile.coordinates;
      context.fillStyle =
        oasisColors[decodeGraphicsProperty(oasisGraphics).oasisResource];
      // The overlap hides the seams between the tiles of an oasis
      context.fillRect(
        toX(x - 0.5),
        toY(y + 0.5),
        tileSize + 0.3,
        tileSize + 0.3,
      );
    }

    const isDetailed = tileSize >= MIN_DETAILED_TILE_SIZE;

    if (isDetailed) {
      context.save();
      context.beginPath();
      context.arc(center.x, center.y, landRadius, 0, Math.PI * 2);
      context.clip();
      context.beginPath();

      const half = gridSize / 2;
      for (let line = -half; line <= half; line += 1) {
        context.moveTo(toX(line), toY(half));
        context.lineTo(toX(line), toY(-half));
        context.moveTo(toX(-half), toY(line));
        context.lineTo(toX(half), toY(line));
      }

      context.lineWidth = 1;
      context.strokeStyle = GRID_COLOR;
      context.stroke();
      context.restore();
    }

    for (const { coordinates, owner } of villages) {
      const { faction } = owner!;
      const isPlayer = faction === 'player';
      const color = isPlayer
        ? reputationColors.player
        : shouldShowFactionReputation
          ? reputationColors[getReputation(faction).reputationLevel]
          : NEUTRAL_VILLAGE_COLOR;

      const left = toX(coordinates.x - 0.5);
      const top = toY(coordinates.y + 0.5);

      if (isDetailed) {
        context.fillStyle = 'rgba(255, 255, 255, 0.45)';
        context.fillRect(left, top, tileSize, tileSize);
        context.lineWidth = 2;
        context.strokeStyle = color;
        context.strokeRect(left + 1, top + 1, tileSize - 2, tileSize - 2);
      } else {
        context.fillStyle = color;
        context.fillRect(left, top, tileSize, tileSize);
      }
    }

    for (const [tileId, { color }] of mapMarkersByTileId) {
      const tile = map[tileId - 1];

      if (tile) {
        drawDot(tile.coordinates, Math.max(3, tileSize * 0.5), color, 1.5);
      }
    }

    // Current village
    drawDot(
      village,
      Math.max(3.5, tileSize * 0.5),
      reputationColors.player,
      1.5,
    );
    context.beginPath();
    context.arc(
      toX(village.x),
      toY(village.y),
      Math.max(7, tileSize),
      0,
      Math.PI * 2,
    );
    context.lineWidth = 2.5;
    context.strokeStyle = '#ffffff';
    context.stroke();
  }, [
    map,
    width,
    height,
    tileSize,
    center,
    gridSize,
    village,
    mapMarkersByTileId,
    shouldShowFactionReputation,
    getReputation,
  ]);

  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    // Keyboard clicks have no position
    if (event.detail === 0) {
      const { left, top } = event.currentTarget.getBoundingClientRect();
      onSelect(
        left + center.x + village.x * tileSize,
        top + center.y - village.y * tileSize,
      );
      return;
    }

    onSelect(event.clientX, event.clientY);
  };

  return (
    <button
      type="button"
      aria-label={t('Zoom in')}
      className="block cursor-zoom-in"
      data-testid="map-overview"
      onClick={onClick}
    >
      <canvas
        ref={canvasRef}
        style={{ width, height }}
      />
    </button>
  );
};
