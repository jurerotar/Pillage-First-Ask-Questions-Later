import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import type { Resources as ResourcesType } from '@pillage-first/types/models/resource';
import { tileIdToCoordinates } from '@pillage-first/utils/map';
import { OverflowContainer } from 'app/(game)/(...village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(...village-slug)/components/countdown';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useEventsByType } from 'app/(game)/(...village-slug)/hooks/use-events-by-type';
import { useServer } from 'app/(game)/(...village-slug)/hooks/use-server';
import { Text } from 'app/components/text';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useIntl } from 'app/hooks/use-intl';

const getResourceTotal = (resources: ResourcesType) => {
  return resources.wood + resources.clay + resources.iron + resources.wheat;
};

const getResourceList = (resources: ResourcesType) => {
  return [resources.wood, resources.clay, resources.iron, resources.wheat];
};

const getResourceTotals = (events: MerchantMovementEvent[]): ResourcesType => {
  const totals = {
    wood: 0,
    clay: 0,
    iron: 0,
    wheat: 0,
  };

  for (const event of events) {
    totals.wood +=
      event.resources.wood + event.repeatResources.wood * event.repeatRemaining;
    totals.clay +=
      event.resources.clay + event.repeatResources.clay * event.repeatRemaining;
    totals.iron +=
      event.resources.iron + event.repeatResources.iron * event.repeatRemaining;
    totals.wheat +=
      event.resources.wheat +
      event.repeatResources.wheat * event.repeatRemaining;
  }

  return totals;
};

const TileMapLink = ({
  tileId,
  mapSize,
}: {
  tileId: number;
  mapSize: number;
}) => {
  const { x, y } = tileIdToCoordinates(tileId, mapSize);

  return (
    <Text variant="link">
      <Link to={`../map?x=${x}&y=${y}`}>
        ({x} | {y})
      </Link>
    </Text>
  );
};

type MerchantMovementEvent = GameEvent<'resourceTransfer'>;

const MerchantMovementTableSection = ({
  title,
  events,
  emptyMessage,
  currentVillageId,
  mapSize,
  hideResources = false,
  hideMerchants = false,
}: {
  title: string;
  events: MerchantMovementEvent[];
  emptyMessage: string;
  currentVillageId: number;
  mapSize: number;
  hideResources?: boolean;
  hideMerchants?: boolean;
}) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const columnCount = 5 - Number(hideResources) - Number(hideMerchants);
  const totalResources = getResourceTotals(events);

  return (
    <div className="space-y-2">
      <Text
        as="h3"
        className="font-medium"
      >
        {title}
      </Text>
      {!hideResources && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Text className="text-sm text-muted-foreground">
            {t('Total resources')}:
          </Text>
          <span className="inline-flex flex-wrap gap-2">
            <Resources
              iconClassName="size-4"
              resources={getResourceList(totalResources)}
            />
          </span>
        </div>
      )}
      <OverflowContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{t('Origin')}</TableHeaderCell>
              <TableHeaderCell>{t('Destination')}</TableHeaderCell>
              {!hideResources && (
                <TableHeaderCell>{t('Resources')}</TableHeaderCell>
              )}
              {!hideMerchants && (
                <TableHeaderCell>{t('Merchants')}</TableHeaderCell>
              )}
              <TableHeaderCell>{t('Remaining time')}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {events.map((event) => {
              const didOriginateFromCurrentVillage =
                event.villageId === currentVillageId;

              return (
                <TableRow key={event.id}>
                  <TableCell>
                    <TileMapLink
                      tileId={event.originTileId}
                      mapSize={mapSize}
                    />
                  </TableCell>
                  <TableCell>
                    <TileMapLink
                      tileId={event.targetTileId}
                      mapSize={mapSize}
                    />
                  </TableCell>
                  {!hideResources && (
                    <TableCell>
                      <span className="grid grid-cols-4 lg:grid-cols-2 justify-items-center gap-2">
                        <Resources
                          resources={getResourceList(event.resources)}
                        />
                      </span>
                    </TableCell>
                  )}
                  {!hideMerchants && (
                    <TableCell>
                      {didOriginateFromCurrentVillage
                        ? formatNumber(event.merchantAmount)
                        : '/'}
                    </TableCell>
                  )}
                  <TableCell>
                    <Countdown endsAt={event.resolvesAt} />
                  </TableCell>
                </TableRow>
              );
            })}
            {events.length === 0 && (
              <TableRow>
                <TableCell colSpan={columnCount}>{emptyMessage}</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </OverflowContainer>
    </div>
  );
};

export const MerchantMovementTable = () => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { eventsByType: resourceTransferEvents } =
    useEventsByType('resourceTransfer');
  const { mapSize } = useServer();

  const incomingMerchantEvents = resourceTransferEvents.filter((event) => {
    return (
      event.targetVillageId === currentVillage.id &&
      getResourceTotal(event.resources) > 0
    );
  });
  const outgoingMerchantEvents = resourceTransferEvents.filter((event) => {
    return (
      event.villageId === currentVillage.id &&
      getResourceTotal(event.resources) > 0
    );
  });
  const returningMerchantEvents = resourceTransferEvents.filter((event) => {
    return (
      event.villageId === currentVillage.id &&
      getResourceTotal(event.resources) === 0
    );
  });

  return (
    <div className="space-y-4">
      <MerchantMovementTableSection
        title={t('Incoming merchants')}
        events={incomingMerchantEvents}
        emptyMessage={t('No incoming merchants are currently on the way')}
        currentVillageId={currentVillage.id}
        mapSize={mapSize}
        hideMerchants
      />
      <MerchantMovementTableSection
        title={t('Outgoing merchants')}
        events={outgoingMerchantEvents}
        emptyMessage={t('No outgoing merchants are currently on the way')}
        currentVillageId={currentVillage.id}
        mapSize={mapSize}
      />
      <MerchantMovementTableSection
        title={t('Returning merchants')}
        events={returningMerchantEvents}
        emptyMessage={t('No merchants are currently returning')}
        currentVillageId={currentVillage.id}
        mapSize={mapSize}
        hideResources
      />
    </div>
  );
};
