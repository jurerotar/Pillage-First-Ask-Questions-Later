import type { ComponentProps } from 'react';
import { Link } from 'react-router';
import {
  type PillageFirstLayerPosition,
  pillageFirstDefaultBuildingOutlines,
  pillageFirstGraphicPackPositions,
} from '@pillage-first/graphics';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import styles from './resource-map.module.scss';

const { canvas, layers } = pillageFirstGraphicPackPositions.default;
const villageGraphicFile = 'buildings/village/placeholder.avif';

export const resourceMapAspectRatio = `${canvas.width} / ${canvas.height}`;
export const resourceMapIndicatorZIndex = layers.length * 2;

const artworkLayers = layers.filter(
  ({ file }) =>
    file.startsWith('buildings/resources/') || file === villageGraphicFile,
);
const artworkLeft = Math.min(...artworkLayers.map(({ x }) => x));
const artworkTop = Math.min(...artworkLayers.map(({ y }) => y));
const artworkRight = Math.max(
  ...artworkLayers.map(({ x, width }) => x + width),
);
const artworkBottom = Math.max(
  ...artworkLayers.map(({ y, height }) => y + height),
);
const artworkCenterX = (artworkLeft + artworkRight) / 2;
const artworkCenterY = (artworkTop + artworkBottom) / 2;
// Frame the foreground on the same canvas as the original indicator anchors.
const artworkScale =
  84 / Math.max(artworkRight - artworkLeft, artworkBottom - artworkTop);

const layerByFile = new Map(
  layers.map((layer, index) => [layer.file, { layer, index }]),
);

const getGraphic = (file: string) => {
  const entry = layerByFile.get(file);
  const asset = `graphic-packs/default/${file}`;
  const outline = pillageFirstDefaultBuildingOutlines[asset];

  if (!entry || !outline) {
    return undefined;
  }

  return {
    ...entry,
    outline,
    href: `/${asset}?v=${import.meta.env.GRAPHICS_VERSION}`,
  };
};

export type ResourceMapGraphicData = NonNullable<ReturnType<typeof getGraphic>>;

export const villageMapGraphic = getGraphic(villageGraphicFile);

const resourcePrefixes: Partial<Record<BuildingField['buildingId'], string>> = {
  WOODCUTTER: 'wood',
  CLAY_PIT: 'clay',
  IRON_MINE: 'iron',
  WHEAT_FIELD: 'wheat',
};

export const getResourceFieldGraphic = ({ id, buildingId }: BuildingField) => {
  const prefix = resourcePrefixes[buildingId];
  if (!prefix || id < 1 || id > 18) {
    return undefined;
  }

  const name = prefix === 'wheat' && id === 18 ? 'wheat_18' : `${prefix}-${id}`;
  return getGraphic(`buildings/resources/${name}.avif`);
};

export const getMapLayerStyle = ({
  x,
  y,
  width,
  height,
}: PillageFirstLayerPosition) => ({
  left: `${50 + (x - artworkCenterX) * artworkScale}%`,
  top: `${50 + (y - artworkCenterY) * artworkScale}%`,
  width: `${width * artworkScale}%`,
  height: `${height * artworkScale}%`,
});

type ResourceMapGraphicProps = ComponentProps<typeof Link> & {
  graphic: ResourceMapGraphicData;
};

export const ResourceMapGraphic = ({
  graphic,
  ...linkProps
}: ResourceMapGraphicProps) => {
  const { width, height, path } = graphic.outline;

  return (
    <>
      <img
        alt=""
        className={styles.artwork}
        src={graphic.href}
        style={{ zIndex: graphic.index }}
        draggable={false}
      />
      {/* biome-ignore lint/a11y/noSvgWithoutTitle: The link carries the accessible name. */}
      <svg
        className={styles.overlay}
        style={{ zIndex: layers.length + graphic.index }}
        viewBox={`0 0 ${width} ${height}`}
      >
        <Link
          {...linkProps}
          className={styles.link}
        >
          <path
            d={path}
            fill="transparent"
            vectorEffect="non-scaling-stroke"
          />
        </Link>
      </svg>
    </>
  );
};
