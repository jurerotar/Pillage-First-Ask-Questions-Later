import { clsx } from 'clsx';
import { Suspense, use, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import {
  type MapMarker,
  mapMarkerColorPresets,
} from '@pillage-first/types/models/map-marker';
import type {
  OasisTile,
  OccupiableTile,
  OccupiedOasisTile,
  OccupiedOccupiableTile,
  Tile,
} from '@pillage-first/types/models/tile';
import { isOffensiveTroopMovementType } from '@pillage-first/utils/guards/event';
import {
  isOasisTile,
  isOccupiableOasisTile,
  isOccupiedOasisTile,
  isOccupiedOccupiableTile,
} from '@pillage-first/utils/guards/map';
import { parseResourcesFromRFC } from '@pillage-first/utils/map';
import { useOasisBonuses } from 'app/(game)/(village-slug)/(map)/hooks/use-oasis-bonuses';
import { useTileTroops } from 'app/(game)/(village-slug)/(map)/hooks/use-tile-troops';
import { getReportSubject } from 'app/(game)/(village-slug)/(reports)/utils/report-subject';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { ReputationBadge } from 'app/(game)/(village-slug)/components/reputation-badge';
import { Resources } from 'app/(game)/(village-slug)/components/resources';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useTileReports } from 'app/(game)/(village-slug)/hooks/reports/use-tile-reports';
import { useTileTroopMovements } from 'app/(game)/(village-slug)/hooks/troops/use-tile-troop-movements';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { useReputations } from 'app/(game)/(village-slug)/hooks/use-reputations';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { DialogDescription, DialogHeader } from 'app/components/ui/dialog';
import { Input } from 'app/components/ui/input';
import { Label } from 'app/components/ui/label';
import { Pagination } from 'app/components/ui/pagination';
import { Skeleton } from 'app/components/ui/skeleton';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from 'app/components/ui/toggle-group';
import { useIntl } from 'app/hooks/use-intl';
import { CookieContext } from 'app/providers/cookie-context';
import { EnterVillageAction } from './enter-village-action';
import { FoundNewVillageAction } from './found-new-village-action';
import { OasisSimulatorAction } from './oasis-simulator-action';
import { OccupyOasisAction } from './occupy-oasis-action';
import { SendResourcesAction } from './send-resources-action';
import { TileActionsHeader } from './tile-actions-header';
import { TroopAction } from './troop-action';

type TileModalResourcesProps = {
  tile: OccupiableTile;
};

const TileModalResources = ({ tile }: TileModalResourcesProps) => {
  const resources = parseResourcesFromRFC(
    tile.attributes.resourceFieldComposition,
  );

  return (
    <div className="flex gap-2 justify-start text-sm">
      <Resources
        iconClassName="size-4"
        resources={resources}
      />
    </div>
  );
};

type TileModalProps = {
  tile: Tile;
};

type TileModalActionsProps = {
  onCenterMap: (coordinates: Tile['coordinates']) => void;
  onAttackOrRaid: (tile: OccupiedOccupiableTile | OasisTile) => void;
  onFoundNewVillage: (tile: OccupiableTile) => void;
  onReinforceVillage: (tile: OccupiedOccupiableTile | OasisTile) => void;
  onSendResources: (tile: OccupiedOccupiableTile) => void;
};

type TileModalMarkerProps = {
  mapMarkersByTileId: ReadonlyMap<MapMarker['tileId'], MapMarker>;
  createMapMarker: (args: {
    tileId: number;
    description: string;
    color: MapMarker['color'];
    icon: MapMarker['icon'];
  }) => void;
  deleteMapMarker: (args: { tileId: number }) => void;
};

type TileDialogProps = {
  tile: OasisTile | OccupiableTile | OccupiedOccupiableTile;
} & TileModalMarkerProps &
  TileModalActionsProps;

type MapMarkerFormValues = {
  description: string;
  color: MapMarker['color'];
  icon: MapMarker['icon'];
};

const TileModalMarker = ({
  tile,
  mapMarkersByTileId,
  createMapMarker,
  deleteMapMarker,
}: TileModalProps & TileModalMarkerProps) => {
  const { t } = useTranslation();
  const marker = mapMarkersByTileId.get(tile.id);
  const form = useForm<MapMarkerFormValues>({
    defaultValues: {
      description: '',
      color: '#ffffff',
      icon: 'mapMarker',
    },
  });

  const color = form.watch('color');
  const icon = form.watch('icon');

  const iconOptions = [
    { icon: 'mapMarker', label: t('Flag') },
    { icon: 'mapMarkerAttack', label: t('Attack') },
    { icon: 'mapMarkerDefence', label: t('Defence') },
    { icon: 'mapMarkerSettlement', label: t('Settlement') },
    { icon: 'mapMarkerDanger', label: t('Danger') },
    { icon: 'mapMarkerTreasure', label: t('Treasure') },
  ] satisfies { icon: MapMarker['icon']; label: string }[];

  useEffect(() => {
    if (!marker) {
      form.reset();
      return;
    }

    form.reset(
      {
        description: marker.description,
        color: marker.color,
        icon: marker.icon,
      },
      { keepDefaultValues: true },
    );
  }, [form, marker]);

  const onSubmit = form.handleSubmit(({ description, color, icon }) => {
    createMapMarker({
      tileId: tile.id,
      description: description.trim(),
      color,
      icon,
    });
  });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={onSubmit}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('Icon')}</legend>
        <ToggleGroup
          variant="outline"
          size="sm"
          value={[icon]}
          aria-label={t('Icon')}
          className="flex-wrap"
          onValueChange={([value]) => {
            const option = iconOptions.find((option) => option.icon === value);
            if (option) {
              form.setValue('icon', option.icon, { shouldDirty: true });
            }
          }}
        >
          {iconOptions.map((option) => (
            <ToggleGroupItem
              key={option.icon}
              value={option.icon}
              aria-label={option.label}
              data-tooltip-id="general-tooltip"
              data-tooltip-content={option.label}
            >
              <Icon
                type={option.icon}
                className="grayscale"
                shouldShowTooltip={false}
              />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </fieldset>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">{t('Color')}</span>
        <div className="flex flex-wrap gap-2">
          {mapMarkerColorPresets.map((markerColor) => (
            <button
              aria-pressed={color === markerColor}
              aria-label={t('{{color}} marker', {
                color: markerColor,
              })}
              className={clsx(
                'size-8 rounded-full border border-border outline-none transition-all focus-visible:ring-ring/50 focus-visible:ring-[3px]',
                color === markerColor && 'ring-2 ring-ring ring-offset-2',
              )}
              key={markerColor}
              onClick={() =>
                form.setValue('color', markerColor, {
                  shouldDirty: true,
                })
              }
              style={{ backgroundColor: markerColor }}
              type="button"
            />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`map-marker-description-${tile.id}`}>
          {t('Description')}
        </Label>
        <Input
          id={`map-marker-description-${tile.id}`}
          maxLength={120}
          placeholder={t('Map marker description')}
          {...form.register('description')}
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button
          className="w-fit"
          type="submit"
        >
          {marker ? t('Update map marker') : t('Create map marker')}
        </Button>
        {marker && (
          <Button
            onClick={() => {
              deleteMapMarker({ tileId: tile.id });
            }}
            type="button"
            variant="destructive"
          >
            {t('Delete')}
          </Button>
        )}
      </div>
    </form>
  );
};

type TileModalMarkerDescriptionProps = {
  mapMarkersByTileId: ReadonlyMap<MapMarker['tileId'], MapMarker>;
  tile: Tile;
};

const TileModalMarkerDescription = ({
  mapMarkersByTileId,
  tile,
}: TileModalMarkerDescriptionProps) => {
  const marker = mapMarkersByTileId.get(tile.id);

  if (!marker?.description) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="flex items-center gap-1 font-medium">
        <Icon
          className="size-4"
          shouldShowTooltip={false}
          style={{ color: marker.color }}
          type={marker.icon}
        />
        <span className="text-muted-foreground">{marker.description}</span>
      </span>
    </div>
  );
};

type TileModalPlayerInfoProps = {
  tile: OccupiedOasisTile | OccupiedOccupiableTile;
};

const TileModalPlayerInfo = ({ tile }: TileModalPlayerInfoProps) => {
  const { t } = useTranslation();
  const { getReputation } = useReputations();

  const { tribe, name, faction, slug } = tile.owner;
  const { population } = tile.ownerVillage;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex">
        {t('Player')} -
        <Text
          className="ml-1"
          variant="link"
        >
          <Link to={`../players/${slug}`}>{name}</Link>
        </Text>
      </div>
      {faction !== 'player' && (
        <>
          <span>
            {t('Faction')} - {t(`FACTIONS.${faction.toUpperCase()}`)}
          </span>
          <span>
            {t('Reputation')} -{' '}
            <ReputationBadge
              reputationLevel={getReputation(faction).reputationLevel}
            />
          </span>
        </>
      )}
      <span>
        {t('Tribe')} - {t(`TRIBES.${tribe.toUpperCase()}`)}
      </span>
      <span>
        {t('Population')} - {population}
      </span>
    </div>
  );
};

type OasisTileModalProps = {
  onCenterMap: TileModalActionsProps['onCenterMap'];
  tile: OasisTile;
  onAttackOrRaid: (tile: OasisTile) => void;
  onReinforceVillage: (tile: OasisTile) => void;
};

type OasisTileModalAnimalsProps = {
  tile: OasisTile;
};

const OasisTileModalAnimals = ({ tile }: OasisTileModalAnimalsProps) => {
  const { tileTroops } = useTileTroops(tile.id);
  return (
    <div className="flex flex-wrap gap-2 empty:hidden">
      {tileTroops.map(({ unitId, amount }) => (
        <span
          key={unitId}
          className="flex items-center gap-1 text-sm"
        >
          <Icon
            className="size-4"
            type={unitIdToUnitIconMapper(unitId)}
          />
          {amount}
        </span>
      ))}
    </div>
  );
};

const OasisTileModalAnimalsSkeleton = () => {
  return (
    <div className="flex flex-wrap gap-2">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton
          // biome-ignore lint/suspicious/noArrayIndexKey: It's a static loading placeholder.
          key={`animal-skeleton-${i}`}
          className="h-4 w-10 rounded-xs"
        />
      ))}
    </div>
  );
};

const OasisTileModal = ({
  onCenterMap,
  tile,
  onAttackOrRaid,
  onReinforceVillage,
}: OasisTileModalProps) => {
  const { t } = useTranslation();
  const { oasisBonuses } = useOasisBonuses(tile.id);

  const isOccupiable = isOccupiableOasisTile(tile);
  const isOccupied = isOccupiedOasisTile(tile);
  const isOwnedByPlayer = isOccupied && tile.owner.id === PLAYER_ID;

  return (
    <DialogHeader>
      <DialogDescription>
        {!isOccupiable && (
          <span>
            {t('You cannot occupy wilderness or found a village here.')}
          </span>
        )}
        {isOccupiable && isOccupied && (
          <span>
            {tile.owner.id === PLAYER_ID
              ? t(
                  'This oasis is occupied by you and is producing resources for village {{villageName}}.',
                  {
                    villageName: tile.ownerVillage.name,
                  },
                )
              : t(
                  'This oasis is occupied by another player. You can raid it, but doing so may trigger retaliations.',
                )}
          </span>
        )}
        {isOccupiable && !isOccupied && (
          <span>
            {t(
              'This is an occupiable oasis. You can occupy this oasis by upgrading {{herosMansion}} to levels 10, 15 or 20.',
              {
                herosMansion: t('BUILDINGS.HEROS_MANSION.NAME'),
              },
            )}
          </span>
        )}
      </DialogDescription>
      {isOccupiable && (
        <div className="flex justify-start gap-2 items-center">
          {oasisBonuses.map(({ resource, bonus }) => (
            <span
              key={resource}
              className="flex items-center gap-1"
            >
              <Icon
                className="size-4"
                type={resource}
              />
              <span>{bonus}%</span>
            </span>
          ))}
        </div>
      )}
      {!isOccupied && (
        <Suspense fallback={<OasisTileModalAnimalsSkeleton />}>
          <OasisTileModalAnimals tile={tile} />
        </Suspense>
      )}
      {isOccupied && <TileModalPlayerInfo tile={tile} />}
      <div className="flex flex-col gap-2">
        <TileActionsHeader
          tile={tile}
          onCenterMap={onCenterMap}
        />
        {isOccupiable && !isOccupied && (
          <Suspense fallback={null}>
            <OasisSimulatorAction tile={tile} />
          </Suspense>
        )}
        {isOccupiable &&
          (isOwnedByPlayer ? (
            <TroopAction
              label={t('Reinforce oasis')}
              onClick={() => onReinforceVillage(tile)}
            />
          ) : (
            <>
              <Suspense fallback={<Skeleton className="h-6 w-24" />}>
                <OccupyOasisAction tile={tile} />
              </Suspense>
              <TroopAction
                offensive
                label={t('Send troops')}
                onClick={() => onAttackOrRaid(tile)}
              />
            </>
          ))}
      </div>
    </DialogHeader>
  );
};

type OccupiableTileModalProps = {
  tile: OccupiableTile;
} & Pick<TileModalActionsProps, 'onFoundNewVillage' | 'onCenterMap'>;

const OccupiableTileModal = ({
  onCenterMap,
  tile,
  onFoundNewVillage,
}: OccupiableTileModalProps) => {
  const { t } = useTranslation();

  return (
    <>
      <DialogHeader>
        <TileModalResources tile={tile} />
        <DialogDescription>
          {t(
            'To found a village here, send 3 settlers from a village with a level 1 Rally Point or higher.',
          )}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-2">
        <TileActionsHeader
          tile={tile}
          onCenterMap={onCenterMap}
        />
        <FoundNewVillageAction
          tile={tile}
          onFoundNewVillage={onFoundNewVillage}
        />
      </div>
    </>
  );
};

type OccupiedOccupiableTileModalProps = {
  tile: OccupiedOccupiableTile;
} & Pick<
  TileModalActionsProps,
  'onCenterMap' | 'onAttackOrRaid' | 'onReinforceVillage' | 'onSendResources'
>;

const OccupiedOccupiableTileModal = ({
  onCenterMap,
  tile,
  onAttackOrRaid,
  onReinforceVillage,
  onSendResources,
}: OccupiedOccupiableTileModalProps) => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();

  const { owner, ownerVillage } = tile;
  const { id: playerId } = owner;
  const { slug: villageSlug } = ownerVillage;

  const isOwnedByPlayer = playerId === PLAYER_ID;
  const isCurrentVillage = tile.id === currentVillage.tileId;

  return (
    <>
      <DialogHeader>
        <TileModalResources tile={tile} />
        <DialogDescription>
          {isOwnedByPlayer
            ? t('This is your village.')
            : t(
                'This village belongs to another player. Attacking or raiding it may provoke retaliation.',
              )}
        </DialogDescription>
      </DialogHeader>
      <TileModalPlayerInfo tile={tile} />
      <div className="flex flex-col gap-2">
        <TileActionsHeader
          tile={tile}
          onCenterMap={onCenterMap}
        />
        {isOwnedByPlayer && villageSlug !== null && (
          <EnterVillageAction villageSlug={villageSlug} />
        )}
        {!isOwnedByPlayer && (
          <TroopAction
            offensive
            label={t('Send troops')}
            onClick={() => onAttackOrRaid(tile)}
          />
        )}
        {isOwnedByPlayer && !isCurrentVillage && (
          <>
            <TroopAction
              label={t('Reinforce village')}
              onClick={() => onReinforceVillage(tile)}
            />
            <SendResourcesAction
              tile={tile}
              onSendResources={onSendResources}
            />
          </>
        )}
      </div>
    </>
  );
};

const TileModalMovements = ({ tile }: TileModalProps) => {
  const { t } = useTranslation();
  const intl = useIntl();
  const { troopMovements: movements } = useTileTroopMovements(tile.id);
  const pagination = usePagination(movements, 5);

  const labels = {
    troopMovementReinforcements: t('Reinforcements'),
    troopMovementRelocation: t('Troop relocation'),
    troopMovementReturn: t('Returning troops'),
    troopMovementFindNewVillage: t('Settlers'),
    troopMovementAttack: t('Attack'),
    troopMovementRaid: t('Raid'),
    troopMovementScouting: t('Scouting'),
    troopMovementAnimalCapture: t('Capture animals'),
    troopMovementOasisOccupation: t('Oasis occupation'),
  };

  if (movements.length === 0) {
    return <Text>{t('No troop movements involving this tile.')}</Text>;
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex max-h-[min(20rem,50dvh)] flex-col divide-y divide-border overflow-y-auto overscroll-contain">
        {pagination.currentPageItems.map((movement) => {
          const isIncoming = movement.targetTileId === tile.id;
          const isOffensive = isOffensiveTroopMovementType(movement.type);
          const icon =
            movement.type === 'troopMovementFindNewVillage'
              ? 'findNewVillage'
              : isOffensive
                ? isIncoming
                  ? 'offensiveMovementIncoming'
                  : 'offensiveMovementOutgoing'
                : isIncoming
                  ? 'deploymentIncoming'
                  : 'deploymentOutgoing';

          return (
            <li
              key={movement.id}
              className="flex shrink-0 items-center gap-2 py-2 text-sm"
            >
              <Icon
                type={icon}
                className="size-4 shrink-0"
                shouldShowTooltip={false}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Text className="font-medium">{labels[movement.type]}</Text>
                <Text className="text-muted-foreground">
                  {movement.originName} ({movement.originCoordinates.x}|
                  {movement.originCoordinates.y}){' → '}
                  {movement.targetName} ({movement.targetCoordinates.x}|
                  {movement.targetCoordinates.y})
                </Text>
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 tabular-nums">
                  <span>
                    {t('Arrives in')} <Countdown endsAt={movement.resolvesAt} />
                  </span>
                  <time
                    dateTime={new Date(movement.resolvesAt).toISOString()}
                    className="text-muted-foreground"
                  >
                    {intl.dateTime.format(movement.resolvesAt)}
                  </time>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {pagination.pageCount > 1 && (
        <div className="flex justify-end">
          <Pagination {...pagination} />
        </div>
      )}
    </div>
  );
};

const TileModalReports = ({ tile }: TileModalProps) => {
  const { t } = useTranslation();
  const { locale } = use(CookieContext);
  const { reports: tileReports } = useTileReports(tile.id);

  if (tileReports.length === 0) {
    return <Text>{t('No reports found yet.')}</Text>;
  }

  return (
    <ul className="flex flex-col divide-y divide-border">
      {tileReports.map((report) => (
        <li key={report.id}>
          <Link
            className="flex gap-2 py-2 text-sm hover:bg-accent"
            to={`../reports/${report.id}`}
          >
            <Icon
              className="size-4 shrink-0"
              type={report.outcome}
            />
            <span className="flex min-w-0 flex-col gap-1">
              <Text variant="link">{getReportSubject(report, t)}</Text>
              <time
                className="text-xs text-muted-foreground"
                dateTime={new Date(report.timestamp).toISOString()}
              >
                {new Date(report.timestamp).toLocaleString(locale, {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })}
              </time>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
};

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
