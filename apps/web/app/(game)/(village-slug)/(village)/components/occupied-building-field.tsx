import { clsx } from 'clsx';
import {
  type AnchorHTMLAttributes,
  type HTMLAttributes,
  use,
  useMemo,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { getBuildingDefinition } from '@pillage-first/game-assets/utils/buildings';
import type { BuildingField as BuildingFieldType } from '@pillage-first/types/models/building-field';
import type { BuildingEvent } from '@pillage-first/types/models/game-event';
import { BuildingUpgradeIndicator } from 'app/(game)/(village-slug)/(village)/components/building-upgrade-indicator';
import { useBuildingActions } from 'app/(game)/(village-slug)/(village)/hooks/use-building-actions';
import { useBuildingVirtualLevel } from 'app/(game)/(village-slug)/(village)/hooks/use-building-virtual-level';
import { VillageMapContext } from 'app/(game)/(village-slug)/(village)/providers/village-map-context';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { useBuildingConstructionStatus } from 'app/(game)/(village-slug)/hooks/use-building-construction-error-bag';
import { BuildingUpgradeStatusContext } from 'app/(game)/(village-slug)/providers/building-upgrade-status-provider';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { useLongPress } from 'app/hooks/use-long-press';
import buildingFieldStyles from './building-field.module.scss';
import {
  getMapLayerStyle,
  ResourceMapGraphic,
  type ResourceMapGraphicData,
  resourceMapIndicatorZIndex,
} from './resource-map-graphic';

const villageBuildingFieldClassName =
  'size-10 lg:size-16 rounded-full border border-black/10 dark:border-border';

const buildingFieldLabelClassName =
  'inline-flex flex-col lg:flex-row text-center text-3xs md:text-2xs px-0.5 md:px-1 z-10 bg-background border border-border rounded-xs whitespace-nowrap absolute left-1/2 -translate-x-1/2';

const noop = () => {};

type OccupiedBuildingFieldProps = {
  buildingField: BuildingFieldType;
  graphic?: ResourceMapGraphicData;
};

type OccupiedBuildingFieldContentProps = OccupiedBuildingFieldProps & {
  virtualLevel: number;
  currentBuildingFieldBuildingEvent: BuildingEvent | undefined;
  tab: string;
  isHovered?: boolean;
  onUpgrade?: () => void;
  linkProps?: AnchorHTMLAttributes<HTMLAnchorElement>;
} & HTMLAttributes<HTMLDivElement>;

const OccupiedBuildingFieldContent = ({
  buildingField,
  graphic,
  virtualLevel,
  currentBuildingFieldBuildingEvent,
  tab,
  isHovered = false,
  onUpgrade = noop,
  linkProps,
  ...props
}: OccupiedBuildingFieldContentProps) => {
  const { t } = useTranslation();
  const { isWiderThanLg, shouldShowBuildingNames } = use(VillageMapContext);

  const { id: buildingFieldId, buildingId } = buildingField;
  const buildingName = t(`BUILDINGS.${buildingId}.NAME`);
  const detailsLink = {
    to: { pathname: `${buildingFieldId}`, search: `tab=${tab}` },
    'aria-label': t('View {{building}} details', { building: buildingName }),
    ...linkProps,
  };
  const label = currentBuildingFieldBuildingEvent ? (
    <Countdown
      endsAt={
        currentBuildingFieldBuildingEvent.startsAt +
        currentBuildingFieldBuildingEvent.duration
      }
    />
  ) : (
    buildingName
  );
  const indicator = (
    <BuildingUpgradeIndicator
      isHovered={isHovered}
      buildingField={buildingField}
      nextLevel={virtualLevel + 1}
      buildingEvent={currentBuildingFieldBuildingEvent}
      onUpgrade={onUpgrade}
    />
  );

  if (graphic) {
    return (
      <div
        className="absolute inset-0 pointer-events-none non-selectable"
        {...props}
      >
        <div
          data-building-field-id={buildingFieldId}
          className="absolute"
          style={getMapLayerStyle(graphic.layer)}
        >
          <ResourceMapGraphic
            graphic={graphic}
            {...detailsLink}
          />
        </div>
        <div
          data-building-field-id={buildingFieldId}
          className={clsx(
            buildingFieldStyles[`building-field--${buildingFieldId}`],
            'absolute -translate-x-1/2 -translate-y-1/2',
            isWiderThanLg && 'pointer-events-auto',
          )}
          style={{ zIndex: resourceMapIndicatorZIndex }}
        >
          {indicator}
          {shouldShowBuildingNames && (
            <span
              className={clsx(
                buildingFieldLabelClassName,
                'top-full mt-1 pointer-events-none',
              )}
            >
              {label}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      data-building-field-id={buildingFieldId}
      className={clsx('relative non-selectable', villageBuildingFieldClassName)}
      {...props}
    >
      <Link
        className="absolute inset-0 rounded-full focus:outline-hidden focus:ring-2 focus:ring-black/80 dark:focus:ring-ring"
        {...detailsLink}
      >
        {shouldShowBuildingNames && (
          <span
            className={clsx(
              buildingFieldLabelClassName,
              '-translate-y-1/2 top-[calc(50%+20px)] lg:top-[calc(50%+25px)]',
            )}
          >
            {label}
          </span>
        )}
      </Link>
      <div className="absolute absolute-centering pointer-events-none">
        {indicator}
      </div>
    </div>
  );
};

type OccupiedBuildingFieldActiveProps = OccupiedBuildingFieldProps & {
  virtualLevel: number;
  currentBuildingFieldBuildingEvent: BuildingEvent | undefined;
  tab: string;
};

const OccupiedBuildingFieldActive = ({
  buildingField,
  graphic,
  virtualLevel,
  currentBuildingFieldBuildingEvent,
  tab,
}: OccupiedBuildingFieldActiveProps) => {
  const { isWiderThanLg } = use(VillageMapContext);
  const { id: buildingFieldId, buildingId } = buildingField;

  const { canUpgrade, variant } = useBuildingConstructionStatus(
    buildingId,
    virtualLevel,
    buildingFieldId,
  );

  const status = useMemo(
    () => ({ canUpgrade, errorBag: [], variant }),
    [canUpgrade, variant],
  );

  const { upgradeBuilding } = useBuildingActions(buildingId, buildingFieldId);

  const onLongPress = () => {
    if (canUpgrade) {
      upgradeBuilding();
    }
  };

  const longPress = useLongPress(onLongPress, 1000);

  const [isHovered, setIsHovered] = useState<boolean>(false);

  return (
    <BuildingUpgradeStatusContext value={status}>
      <OccupiedBuildingFieldContent
        buildingField={buildingField}
        graphic={graphic}
        virtualLevel={virtualLevel}
        currentBuildingFieldBuildingEvent={currentBuildingFieldBuildingEvent}
        tab={tab}
        onUpgrade={upgradeBuilding}
        linkProps={isWiderThanLg ? undefined : longPress}
        {...(isWiderThanLg
          ? {
              onMouseEnter: () => setIsHovered(true),
              onMouseLeave: () => setIsHovered(false),
              onFocus: () => setIsHovered(true),
              onBlur: (e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) {
                  setIsHovered(false);
                }
              },
            }
          : {})}
        isHovered={isHovered}
      />
    </BuildingUpgradeStatusContext>
  );
};

export const OccupiedBuildingField = ({
  buildingField,
  graphic,
}: OccupiedBuildingFieldProps) => {
  const { t } = useTranslation();
  const { bookmarks } = use(VillageMapContext);
  const { buildingEventByFieldId } = use(CurrentVillageBuildingQueueContext);

  const { id: buildingFieldId, buildingId } = buildingField;
  const { virtualLevel } = useBuildingVirtualLevel(buildingFieldId);

  const buildingDefinition = getBuildingDefinition(buildingId);
  const isMaxLevel = buildingDefinition.maxLevel === virtualLevel;

  const tab = bookmarks[buildingId] ?? 'default';

  const currentBuildingFieldBuildingEvent =
    buildingEventByFieldId.get(buildingFieldId);

  const content = (
    <OccupiedBuildingFieldContent
      buildingField={buildingField}
      graphic={graphic}
      virtualLevel={virtualLevel}
      currentBuildingFieldBuildingEvent={currentBuildingFieldBuildingEvent}
      tab={tab}
    />
  );

  if (isMaxLevel) {
    const status = {
      canUpgrade: false,
      variant: 'blue' as const,
      errorBag: [t("Building can't be upgraded any further")],
    };

    return (
      <BuildingUpgradeStatusContext value={status}>
        {content}
      </BuildingUpgradeStatusContext>
    );
  }

  return (
    <OccupiedBuildingFieldActive
      buildingField={buildingField}
      graphic={graphic}
      virtualLevel={virtualLevel}
      currentBuildingFieldBuildingEvent={currentBuildingFieldBuildingEvent}
      tab={tab}
    />
  );
};
