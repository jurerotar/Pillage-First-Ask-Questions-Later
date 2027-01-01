import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  OasisTile,
  OccupiableTile,
  OccupiedOccupiableTile,
} from '@pillage-first/types/models/tile';
import {
  isOasisTile,
  isOccupiableOasisTile,
  isOccupiedOccupiableTile,
} from '@pillage-first/utils/guards/map';
import { Skeleton } from 'app/components/ui/skeleton';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';
import { OasisTileModal } from './oasis-tile-modal';
import { OccupiableTileModal } from './occupiable-tile-modal';
import { OccupiedOccupiableTileModal } from './occupied-occupiable-tile-modal';
import {
  TileModalMarker,
  TileModalMarkerDescription,
  type TileModalMarkerProps,
} from './tile-modal-marker';
import { TileModalMovements } from './tile-modal-movements';
import type { TileModalActionsProps } from './tile-modal-props';
import { TileModalReports } from './tile-modal-reports';

type TileDialogProps = {
  tile: OasisTile | OccupiableTile | OccupiedOccupiableTile;
} & TileModalMarkerProps &
  TileModalActionsProps;

export const TileDialog = ({
  onCenterMap,
  tile,
  mapMarkersByTileId,
  createMapMarker,
  deleteMapMarker,
  onAttackOrRaid,
  onFoundNewVillage,
  onReinforceVillage,
  onSendResources,
}: TileDialogProps) => {
  const { t } = useTranslation();

  const hasReports =
    isOccupiedOccupiableTile(tile) || isOccupiableOasisTile(tile);

  return (
    <Tabs
      key={tile.id}
      defaultValue="general"
      className="min-w-0"
    >
      <TabList aria-label={t('Tile information')}>
        <Tab value="general">{t('General')}</Tab>
        <Tab value="marker">{t('Map marker')}</Tab>
        <Tab value="movements">{t('Movements')}</Tab>
        {hasReports && <Tab value="reports">{t('Reports')}</Tab>}
      </TabList>
      <TabPanel
        value="general"
        className="flex flex-col gap-4 border-0 p-0 pt-2"
      >
        {isOasisTile(tile) ? (
          <OasisTileModal
            onCenterMap={onCenterMap}
            tile={tile}
            onAttackOrRaid={onAttackOrRaid}
            onReinforceVillage={onReinforceVillage}
          />
        ) : isOccupiedOccupiableTile(tile) ? (
          <OccupiedOccupiableTileModal
            onCenterMap={onCenterMap}
            tile={tile}
            onAttackOrRaid={onAttackOrRaid}
            onReinforceVillage={onReinforceVillage}
            onSendResources={onSendResources}
          />
        ) : (
          <OccupiableTileModal
            onCenterMap={onCenterMap}
            tile={tile}
            onFoundNewVillage={onFoundNewVillage}
          />
        )}
        <TileModalMarkerDescription
          mapMarkersByTileId={mapMarkersByTileId}
          tile={tile}
        />
      </TabPanel>
      <TabPanel
        value="marker"
        className="border-0 p-0 pt-2"
      >
        <TileModalMarker
          createMapMarker={createMapMarker}
          deleteMapMarker={deleteMapMarker}
          mapMarkersByTileId={mapMarkersByTileId}
          tile={tile}
        />
      </TabPanel>
      <TabPanel
        value="movements"
        className="border-0 p-0 pt-2"
      >
        <Suspense fallback={<Skeleton className="h-24 w-full" />}>
          <TileModalMovements tile={tile} />
        </Suspense>
      </TabPanel>
      {hasReports && (
        <TabPanel
          value="reports"
          className="border-0 p-0 pt-2"
        >
          <Suspense fallback={<Skeleton className="h-24 w-full" />}>
            <TileModalReports tile={tile} />
          </Suspense>
        </TabPanel>
      )}
    </Tabs>
  );
};
