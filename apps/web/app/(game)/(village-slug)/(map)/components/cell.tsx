import { clsx } from 'clsx';
import type { CellComponentProps } from 'react-window';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type { MapFilters } from '@pillage-first/types/models/map-filters';
import type { MapMarker } from '@pillage-first/types/models/map-marker';
import type { Tile } from '@pillage-first/types/models/tile';
import { decodeGraphicsProperty } from '@pillage-first/utils/map';
import {
  BorderIndicator,
  type BorderIndicatorBorderVariant,
} from 'app/(game)/(village-slug)/components/border-indicator';
import { BORDER_TILES_OASIS_VARIANTS } from 'app/(game)/(village-slug)/hooks/use-map';
import type { useReputations } from 'app/(game)/(village-slug)/hooks/use-reputations';
import { Icon } from 'app/components/icon';
import type { IconType } from 'app/components/icons/icons';
import { getOasisBonusIconType } from 'app/components/icons/utils/icons';
import cellStyles from './cell.module.scss';

type CellBaseProps = {
  map: Tile[];
  gridSize: number;
  mapFilters: MapFilters;
  magnification: number;
  mapMarkersByTileId: ReadonlyMap<MapMarker['tileId'], MapMarker>;
  onClick: (tileId: number) => void;
  getReputation: ReturnType<typeof useReputations>['getReputation'];
};

const wheatFields = new Set(['00018', '11115', '3339']);

type CellIconProps = {
  type: IconType;
  variant: BorderIndicatorBorderVariant;
  magnification: number;
};

const CellIcon = ({ type, variant, magnification }: CellIconProps) => {
  const tileIconClasses = clsx(
    cellStyles['tile-icon'],
    cellStyles[`tile-icon-magnification-${magnification}`],
  );

  return (
    <BorderIndicator
      className={tileIconClasses}
      variant={variant}
    >
      <Icon
        type={type}
        shouldShowTooltip={false}
      />
    </BorderIndicator>
  );
};

const getTileClassNames = (
  tile: Tile,
  oasisGraphics: ReturnType<typeof decodeGraphicsProperty> | null,
  getReputation: CellBaseProps['getReputation'],
  magnification: number,
  shouldShowFactionReputation: boolean,
): string => {
  if (tile.type === 'oasis') {
    if (!oasisGraphics) {
      return clsx(
        cellStyles.tile,
        cellStyles[`border-tile-${tile.attributes.oasisGraphics}`],
      );
    }

    const { oasisResource, oasisGroup, oasisGroupPositions, variant } =
      oasisGraphics;
    return clsx(
      cellStyles.tile,
      cellStyles[
        `oasis-tile-${oasisResource}-${oasisGroup}-${oasisGroupPositions}-${variant}`
      ],
    );
  }

  if (tile.owner === null) {
    return clsx(
      cellStyles.tile,
      cellStyles[`unoccupied-tile-${tile.attributes.resourceFieldComposition}`],
    );
  }

  if (tile.ownerVillage === null) {
    return '';
  }

  const { faction, tribe } = tile.owner;
  const { population } = tile.ownerVillage;
  const villageSize = population < 250 ? 'sm' : population < 750 ? 'md' : 'lg';
  const reputationLevel =
    shouldShowFactionReputation &&
    (faction === 'player' ? 'player' : getReputation(faction).reputationLevel);

  return clsx(
    cellStyles.tile,
    cellStyles['occupied-tile'],
    cellStyles[`occupied-tile-${tribe}-${villageSize}`],
    cellStyles[`occupied-tile-magnification-${magnification}`],
    reputationLevel &&
      cellStyles[`occupied-tile-reputation-${reputationLevel}`],
  );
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
  mapMarkersByTileId,
}: CellComponentProps<CellBaseProps>) => {
  const tileIndex = gridSize * rowIndex + columnIndex;
  const tileId = tileIndex + 1;

  const tile = map[tileIndex];
  const isBorderTile =
    tile.type === 'oasis' &&
    tile.attributes.bonusType === null &&
    BORDER_TILES_OASIS_VARIANTS.has(tile.attributes.oasisGraphics);
  const marker = isBorderTile ? undefined : mapMarkersByTileId.get(tile.id);

  const oasisGraphics =
    tile.type === 'oasis' && !isBorderTile
      ? decodeGraphicsProperty(tile.attributes.oasisGraphics)
      : null;

  return (
    <button
      {...ariaAttributes}
      onClick={() => onClick(tileId)}
      type="button"
      style={style}
      data-tile-id={tileId}
      className={getTileClassNames(
        tile,
        oasisGraphics,
        getReputation,
        magnification,
        mapFilters.shouldShowFactionReputation,
      )}
    >
      {marker && (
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
      {mapFilters.shouldShowOasisIcons &&
        tile.type === 'oasis' &&
        oasisGraphics &&
        tile.attributes.bonusType !== null && (
          <CellIcon
            type={getOasisBonusIconType(
              oasisGraphics.oasisResource,
              tile.attributes.bonusType,
            )}
            magnification={magnification}
            variant={
              tile.owner === null
                ? 'green'
                : tile.owner.id === PLAYER_ID
                  ? 'blue'
                  : 'red'
            }
          />
        )}
      {mapFilters.shouldShowWheatFields &&
        tile.type === 'free' &&
        wheatFields.has(tile.attributes.resourceFieldComposition) && (
          <CellIcon
            type="wheat"
            variant="yellow"
            magnification={magnification}
          />
        )}
    </button>
  );
};
