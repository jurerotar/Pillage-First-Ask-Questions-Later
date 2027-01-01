import { clsx } from 'clsx';
import type { CellComponentProps } from 'react-window';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type { MapFilters } from '@pillage-first/types/models/map-filters';
import type { MapMarker } from '@pillage-first/types/models/map-marker';
import type { Preferences } from '@pillage-first/types/models/preferences';
import { decodeGraphicsProperty } from '@pillage-first/utils/map';
import { BorderIndicator } from 'app/(game)/(...village-slug)/components/border-indicator';
import {
  BORDER_TILES_OASIS_VARIANTS,
  type useMap,
} from 'app/(game)/(...village-slug)/hooks/use-map';
import type { useReputations } from 'app/(game)/(...village-slug)/hooks/use-reputations';
import { Icon } from 'app/components/icon';
import { getOasisBonusIconType } from 'app/components/icons/utils/icons';
import cellStyles from './cell.module.scss';

type Tile = ReturnType<typeof useMap>['map'][0];

type CellBaseProps = {
  map: Tile[];
  gridSize: number;
  mapFilters: MapFilters;
  magnification: number;
  preferences: Preferences;
  mapMarkersByTileId: ReadonlyMap<MapMarker['tileId'], MapMarker>;
  createMapMarker: (args: {
    tileId: number;
    description: string;
    color: MapMarker['color'];
    icon: MapMarker['icon'];
  }) => void;
  deleteMapMarker: (args: { tileId: number }) => void;
  onClick: (tileId: number) => void;
  getReputation: ReturnType<typeof useReputations>['getReputation'];
};

const wheatFields = new Set(['00018', '11115', '3339']);

type CellIconsProps = CellBaseProps & {
  tile: NonNullable<Tile>;
};

const CellIcons = (props: CellIconsProps) => {
  const { tile, mapFilters, magnification } = props;
  const { shouldShowOasisIcons, shouldShowWheatFields } = mapFilters;

  const tileIconClasses = clsx(
    cellStyles['tile-icon'],
    cellStyles[`tile-icon-magnification-${magnification}`],
  );

  if (
    shouldShowWheatFields &&
    tile.type === 'free' &&
    wheatFields.has(tile.attributes.resourceFieldComposition)
  ) {
    return (
      <BorderIndicator
        className={tileIconClasses}
        variant="yellow"
      >
        <Icon
          type="wheat"
          shouldShowTooltip={false}
        />
      </BorderIndicator>
    );
  }

  if (
    shouldShowOasisIcons &&
    tile.type === 'oasis' &&
    tile.attributes.bonusType !== null
  ) {
    const { oasisResource } = decodeGraphicsProperty(
      tile.attributes.oasisGraphics,
    );

    return (
      <BorderIndicator
        className={tileIconClasses}
        variant={
          tile.owner === null
            ? 'green'
            : tile.owner.id === PLAYER_ID
              ? 'blue'
              : 'red'
        }
      >
        <Icon
          type={getOasisBonusIconType(oasisResource, tile.attributes.bonusType)}
          shouldShowTooltip={false}
        />
      </BorderIndicator>
    );
  }

  return null;
};

const getTileClassNames = (
  tile: NonNullable<Tile>,
  getReputation: CellBaseProps['getReputation'],
  magnification: number,
  shouldShowFactionReputation: boolean,
): string => {
  if (tile.type === 'free' && tile.owner === null) {
    const { resourceFieldComposition } = tile.attributes;
    return clsx(
      cellStyles.tile,
      cellStyles[`unoccupied-tile-${resourceFieldComposition}`],
    );
  }

  if (
    tile.type === 'free' &&
    tile.owner !== null &&
    tile.ownerVillage !== null
  ) {
    const { faction, tribe } = tile.owner;
    const population = tile.ownerVillage.population;
    const villageSize =
      population < 250 ? 'sm' : population < 750 ? 'md' : 'lg';
    const reputationLevel =
      faction === 'player' ? 'player' : getReputation(faction).reputationLevel;

    return clsx(
      cellStyles.tile,
      cellStyles['occupied-tile'],
      cellStyles[`occupied-tile-${tribe}-${villageSize}`],
      cellStyles[`occupied-tile-magnification-${magnification}`],
      shouldShowFactionReputation &&
        cellStyles[`occupied-tile-reputation-${reputationLevel}`],
    );
  }

  if (tile.type === 'oasis') {
    const { oasisResource, oasisGroup, oasisGroupPositions, variant } =
      decodeGraphicsProperty(tile.attributes.oasisGraphics);

    return clsx(
      cellStyles.tile,
      cellStyles[
        `oasis-tile-${oasisResource}-${oasisGroup}-${oasisGroupPositions}-${variant}`
      ],
    );
  }

  return '';
};

export const Cell = ({
  ariaAttributes,
  style,
  rowIndex,
  columnIndex,
  map,
  gridSize,
  mapFilters,
  magnification,
  onClick,
  getReputation,
  ...cellProps
}: CellComponentProps<CellBaseProps>) => {
  const tileIndex = gridSize * rowIndex + columnIndex;
  const tileId = tileIndex + 1;

  const tile = map[tileIndex];
  const marker = cellProps.mapMarkersByTileId.get(tile.id);
  const isBorderTile =
    tile.type === 'oasis' &&
    tile.attributes.bonusType === null &&
    BORDER_TILES_OASIS_VARIANTS.has(tile.attributes.oasisGraphics);

  const className = isBorderTile
    ? clsx(
        cellStyles.tile,
        cellStyles[`border-tile-${tile.attributes.oasisGraphics}`],
      )
    : getTileClassNames(
        tile,
        getReputation,
        magnification,
        mapFilters.shouldShowFactionReputation,
      );

  return (
    <button
      {...ariaAttributes}
      onClick={() => onClick(tileId)}
      type="button"
      style={style}
      data-tile-id={tileId}
      className={className}
    >
      {!isBorderTile && marker && (
        <Icon
          className={clsx(
            'size-4 md:size-6',
            cellStyles['map-marker'],
            cellStyles[`map-marker-magnification-${magnification}`],
          )}
          style={{ color: marker.color }}
          type={marker.icon}
          shouldShowTooltip={false}
        />
      )}
      {!isBorderTile && (
        <CellIcons
          tile={tile}
          map={map}
          gridSize={gridSize}
          mapFilters={mapFilters}
          magnification={magnification}
          onClick={onClick}
          getReputation={getReputation}
          {...cellProps}
        />
      )}
    </button>
  );
};
