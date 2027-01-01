import { useClickOutside } from '@mantine/hooks';
import { clsx } from 'clsx';
import { Suspense, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImHammer } from 'react-icons/im';
import { IoIosArrowRoundForward } from 'react-icons/io';
import {
  LuChevronDown,
  LuChevronUp,
  LuConstruction,
  LuGripVertical,
} from 'react-icons/lu';
import { MdCancel } from 'react-icons/md';
import {
  calculateBuildingCostForLevel,
  calculateBuildingDurationForLevel,
  MAX_BUILDING_QUEUE_LENGTH,
} from '@pillage-first/game-assets/utils/buildings';
import { ConstructionReadiness } from 'app/(game)/(...village-slug)/components/construction-readiness';
import { Countdown } from 'app/(game)/(...village-slug)/components/countdown';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';
import { useConstructionQueue } from 'app/(game)/(...village-slug)/hooks/construction/use-construction-queue';
import { useConstructionReadiness } from 'app/(game)/(...village-slug)/hooks/construction/use-construction-readiness';
import type { ScheduledBuildingUpgrade } from 'app/(game)/(...village-slug)/hooks/construction/use-scheduled-building-upgrades';
import { useComputedEffect } from 'app/(game)/(...village-slug)/hooks/use-computed-effect';
import { useGameLayoutState } from 'app/(game)/(...village-slug)/hooks/use-game-layout-state';
import {
  type ConstructionQueueDragHandlers,
  useConstructionQueueDrag,
} from 'app/(game)/(...village-slug)/layout/hooks/use-construction-queue-drag';
import {
  type BuildingUpgradeQueueEntry,
  getBuildingUpgradeQueueEntryKey,
} from 'app/(game)/(...village-slug)/providers/current-village-building-queue-context';
import type { ScheduledBuildingUpgradeReadiness } from 'app/(game)/(...village-slug)/utils/construction-readiness';
import { Icon } from 'app/components/icon';
import { useMediaQuery } from 'app/hooks/use-media-query';
import { formatTime } from 'app/utils/time';

const iconClassName =
  'text-2xl lg:text-3xl bg-background text-muted-foreground px-2 py-2.5 box-content border border-border rounded-xs transition-colors';

type DropTargetStatus = 'valid' | 'invalid';

const getBuildingUpgradeCost = ({
  buildingId,
  level,
}: Pick<BuildingUpgradeQueueEntry, 'buildingId' | 'level'>): number[] =>
  calculateBuildingCostForLevel(buildingId, level);

const getTotalBuildingUpgradeCost = (
  events: Pick<BuildingUpgradeQueueEntry, 'buildingId' | 'level'>[],
): number[] => {
  const totalCost = [0, 0, 0, 0];

  for (const event of events) {
    const eventCost = getBuildingUpgradeCost(event);

    for (const [index, cost] of eventCost.entries()) {
      totalCost[index] += cost;
    }
  }

  return totalCost;
};

type ConstructionQueueCostProps = {
  availableResources?: ScheduledBuildingUpgradeReadiness['projectedResourcesAtStart'];
  resources: number[];
  label?: string;
};

const ConstructionQueueCost = ({
  label,
  resources,
  availableResources,
}: ConstructionQueueCostProps) => (
  <span className="flex max-w-full flex-wrap items-center gap-1 text-xs text-foreground [&>span]:whitespace-nowrap">
    {label && <span className="text-muted-foreground">{label}:</span>}
    <Resources
      availableResources={availableResources}
      iconClassName="size-4"
      resources={resources}
    />
  </span>
);

type ConstructionQueueBuildingProps = {
  readiness: ScheduledBuildingUpgradeReadiness | undefined;
  buildingEvent: BuildingUpgradeQueueEntry;
  isDragging?: boolean;
  dragHandlers?: ConstructionQueueDragHandlers;
  dropTargetStatus?: DropTargetStatus;
  onCancel: (buildingEvent: BuildingUpgradeQueueEntry) => void;
};

const ConstructionQueueBuilding = ({
  readiness,
  buildingEvent,
  isDragging = false,
  dragHandlers,
  dropTargetStatus,
  onCancel,
}: ConstructionQueueBuildingProps) => {
  const { t } = useTranslation();
  const { total: buildingDurationModifier } =
    useComputedEffect('buildingDuration');
  const isScheduledEvent = buildingEvent.type === 'scheduledBuildingUpgrade';
  const scheduledEventCost = isScheduledEvent
    ? getBuildingUpgradeCost(buildingEvent)
    : null;

  return (
    <div
      className={clsx(
        'relative flex items-center gap-2 overflow-hidden rounded-tr rounded-br border-r border-t border-b border-border bg-background px-2 py-1 shadow-xs transition-[background-color,border-color,color,opacity] non-selectable',
        isDragging && 'opacity-60',
        dropTargetStatus === 'valid' &&
          "before:pointer-events-none before:absolute before:inset-0 before:bg-emerald-400/20 before:content-['']",
        dropTargetStatus === 'invalid' &&
          "before:pointer-events-none before:absolute before:inset-0 before:bg-red-500/15 before:content-['']",
      )}
    >
      {isScheduledEvent && dragHandlers ? (
        <button
          aria-label={t('Reorder scheduled construction')}
          className="cursor-grab touch-none active:cursor-grabbing"
          onPointerCancel={dragHandlers.onDragEnd}
          onPointerDown={(event) =>
            dragHandlers.onDragStart(event, buildingEvent.id)
          }
          onPointerMove={dragHandlers.onDragMove}
          onPointerUp={dragHandlers.onDragEnd}
          type="button"
        >
          <LuGripVertical className="text-xl px-1 box-content text-muted-foreground lg:text-2xl" />
        </button>
      ) : (
        <LuConstruction
          aria-label={t('Under construction')}
          className="text-xl px-1 box-content text-muted-foreground lg:text-2xl"
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col border-x border-border px-2 transition-colors">
        <div className="flex items-center gap-2">
          <span className="inline-flex min-w-0 items-center gap-1 whitespace-nowrap">
            {isScheduledEvent && (
              <ConstructionReadiness readiness={readiness} />
            )}
            <b className="truncate">
              {t(`BUILDINGS.${buildingEvent.buildingId}.NAME`)}
            </b>
            <span className="inline-flex shrink-0 items-center text-sm">
              ({buildingEvent.level - 1} <IoIosArrowRoundForward />{' '}
              {buildingEvent.level})
            </span>
          </span>
          {isScheduledEvent && (
            <span
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-muted-foreground"
              title={t('Upgrade duration')}
            >
              <Icon
                type="buildingDuration"
                className="size-4"
              />
              {formatTime(
                calculateBuildingDurationForLevel(
                  buildingEvent.buildingId,
                  buildingEvent.level,
                ) * buildingDurationModifier,
              )}
            </span>
          )}
        </div>
        {!isScheduledEvent && (
          <span className="text-sm">
            <Countdown
              endsAt={buildingEvent.startsAt + buildingEvent.duration}
            />
          </span>
        )}
        {scheduledEventCost && (
          <ConstructionQueueCost
            resources={scheduledEventCost}
            availableResources={
              readiness?.status === 'missing-resources'
                ? readiness.projectedResourcesAtStart
                : undefined
            }
          />
        )}
      </div>

      <button
        aria-label={t('Cancel building construction')}
        onClick={() => onCancel(buildingEvent)}
        type="button"
      >
        <MdCancel className="text-xl text-red-400 lg:text-2xl" />
      </button>
    </div>
  );
};

type CompactConstructionQueueBuildingProps = {
  buildingEvent: BuildingUpgradeQueueEntry;
  isDragging: boolean;
  isSelected: boolean;
  onClick: () => void;
  dragHandlers: ConstructionQueueDragHandlers;
  dropTargetStatus?: DropTargetStatus;
};

const CompactConstructionQueueBuilding = ({
  buildingEvent,
  isDragging,
  isSelected,
  onClick,
  dragHandlers,
  dropTargetStatus,
}: CompactConstructionQueueBuildingProps) => {
  const { t } = useTranslation();
  const isScheduledEvent = buildingEvent.type === 'scheduledBuildingUpgrade';

  return (
    <button
      aria-label={t(`BUILDINGS.${buildingEvent.buildingId}.NAME`)}
      aria-pressed={isSelected}
      className={clsx(
        'relative flex flex-col overflow-hidden rounded-xs border bg-background transition-[background-color,border-color,color,opacity] non-selectable',
        isSelected ? 'border-foreground' : 'border-border',
        isDragging && 'opacity-60',
        dropTargetStatus === 'valid' &&
          "before:pointer-events-none before:absolute before:inset-0 before:bg-emerald-400/20 before:content-['']",
        dropTargetStatus === 'invalid' &&
          "before:pointer-events-none before:absolute before:inset-0 before:bg-red-500/15 before:content-['']",
        isScheduledEvent
          ? 'touch-none cursor-grab active:cursor-grabbing'
          : 'cursor-pointer',
      )}
      onClick={onClick}
      onPointerCancel={isScheduledEvent ? dragHandlers.onDragEnd : undefined}
      onPointerDown={
        isScheduledEvent
          ? (event) => dragHandlers.onDragStart(event, buildingEvent.id)
          : undefined
      }
      onPointerMove={isScheduledEvent ? dragHandlers.onDragMove : undefined}
      onPointerUp={isScheduledEvent ? dragHandlers.onDragEnd : undefined}
      type="button"
    >
      {isScheduledEvent ? (
        <>
          <LuConstruction className="box-content px-2.5 py-2.5 text-2xl text-muted-foreground" />
          <LuGripVertical className="absolute bottom-0 right-0 text-xs text-muted-foreground" />
        </>
      ) : (
        <>
          <LuConstruction className="box-content px-2.5 pb-4 pt-1 text-2xl text-muted-foreground" />
          <Countdown
            className="absolute bottom-0 left-0 w-full border-t border-border bg-background text-center text-2xs leading-none transition-colors"
            endsAt={buildingEvent.startsAt + buildingEvent.duration}
          />
        </>
      )}
    </button>
  );
};

type ConstructionQueueEventSlotProps = {
  readiness: ScheduledBuildingUpgradeReadiness | undefined;
  event: BuildingUpgradeQueueEntry;
  showDetails: boolean;
  draggedId: number | null;
  dropSourceId: number | null;
  selectedEventKey: string | null;
  dragHandlers: ConstructionQueueDragHandlers;
  validDropTargetIds: Set<number>;
  onCancel: (buildingEvent: BuildingUpgradeQueueEntry) => void;
  onSelect: (event: BuildingUpgradeQueueEntry) => void;
};

const ConstructionQueueEventSlot = ({
  readiness,
  event,
  showDetails,
  draggedId,
  dropSourceId,
  selectedEventKey,
  dragHandlers,
  validDropTargetIds,
  onCancel,
  onSelect,
}: ConstructionQueueEventSlotProps) => {
  const eventKey = getBuildingUpgradeQueueEntryKey(event);
  const isScheduledEvent = event.type === 'scheduledBuildingUpgrade';
  const isDragging = isScheduledEvent && event.id === draggedId;
  const dropTargetStatus =
    isScheduledEvent && dropSourceId !== null && event.id !== dropSourceId
      ? validDropTargetIds.has(event.id)
        ? 'valid'
        : 'invalid'
      : undefined;

  return (
    <li data-scheduled-upgrade-id={isScheduledEvent ? event.id : undefined}>
      {showDetails ? (
        <ConstructionQueueBuilding
          readiness={readiness}
          buildingEvent={event}
          dropTargetStatus={dropTargetStatus}
          dragHandlers={dragHandlers}
          isDragging={isDragging}
          onCancel={onCancel}
        />
      ) : (
        <CompactConstructionQueueBuilding
          buildingEvent={event}
          dropTargetStatus={dropTargetStatus}
          dragHandlers={dragHandlers}
          isDragging={isDragging}
          isSelected={eventKey === selectedEventKey}
          onClick={() => onSelect(event)}
        />
      )}
    </li>
  );
};

type ConstructionQueueContentProps = {
  isExtended: boolean;
  onClose: () => void;
  onToggle: () => void;
};

const ConstructionQueueContent = ({
  isExtended,
  onClose,
  onToggle,
}: ConstructionQueueContentProps) => {
  const { t } = useTranslation();
  const {
    buildingUpgradeEvents,
    getSlots,
    cancelBuildingUpgradeQueueEntry,
    reorderScheduledBuildingUpgrades,
  } = useConstructionQueue();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
  const [selectedEventKey, setSelectedEventKey] = useState<string | null>(null);

  const activeEvents = useMemo(
    () =>
      buildingUpgradeEvents.filter(
        (event) => event.type !== 'scheduledBuildingUpgrade',
      ),
    [buildingUpgradeEvents],
  );

  const scheduledEvents = useMemo(
    () =>
      buildingUpgradeEvents.filter(
        (event): event is ScheduledBuildingUpgrade =>
          event.type === 'scheduledBuildingUpgrade',
      ),
    [buildingUpgradeEvents],
  );

  const {
    dragHandlers,
    draggedId,
    orderedEvents: orderedScheduledEvents,
    validDropTargetIds,
  } = useConstructionQueueDrag(
    scheduledEvents,
    reorderScheduledBuildingUpgrades,
  );

  const totalScheduledConstructionCost = useMemo(
    () => getTotalBuildingUpgradeCost(orderedScheduledEvents),
    [orderedScheduledEvents],
  );

  const readinessById = useConstructionReadiness(orderedScheduledEvents);
  const getReadiness = (event: BuildingUpgradeQueueEntry) =>
    event.type === 'scheduledBuildingUpgrade'
      ? readinessById?.get(event.id)
      : undefined;
  const hasShortfall = orderedScheduledEvents.some(
    (event) => getReadiness(event)?.status === 'missing-resources',
  );

  const orderedEvents = [...activeEvents, ...orderedScheduledEvents];
  const selectedEvent = orderedEvents.find(
    (event) => getBuildingUpgradeQueueEntryKey(event) === selectedEventKey,
  );
  const dropSourceId = draggedId;

  const containerRef = useClickOutside<HTMLElement>((event) => {
    if (
      event.target instanceof Element &&
      event.target.closest('[data-construction-readiness]')
    ) {
      return;
    }

    if (isWiderThanLg) {
      return;
    }

    onClose();
    setSelectedEventKey(null);
  });

  const slots = getSlots(orderedEvents);
  const visibleSlots = slots.slice(0, 1);

  const totalCost = orderedScheduledEvents.length > 0 && (
    <div className="min-w-0 self-stretch rounded-tr rounded-br border-r border-t border-b border-border bg-background px-2 py-1 ml-1 shadow-xs transition-[background-color,border-color,color]">
      <ConstructionQueueCost
        label={t('Scheduled cost')}
        resources={totalScheduledConstructionCost}
      />
    </div>
  );

  const renderSlot = (slot: (typeof slots)[number], showDetails: boolean) =>
    slot.type === 'building' ? (
      <ConstructionQueueEventSlot
        dragHandlers={dragHandlers}
        dropSourceId={dropSourceId}
        draggedId={draggedId}
        readiness={getReadiness(slot.event)}
        event={slot.event}
        key={getBuildingUpgradeQueueEntryKey(slot.event)}
        onCancel={cancelBuildingUpgradeQueueEntry}
        onSelect={(event) => {
          const key = getBuildingUpgradeQueueEntryKey(event);
          setSelectedEventKey((current) => (current === key ? null : key));
        }}
        selectedEventKey={selectedEventKey}
        showDetails={showDetails}
        validDropTargetIds={validDropTargetIds}
      />
    ) : (
      <li key={slot.id}>
        <ImHammer className={iconClassName} />
      </li>
    );

  return (
    <aside
      className="fixed bottom-[calc(max(var(--twsa-inset-bottom),2rem)+4.5rem)] left-safe z-30 flex max-w-[calc(100vw-var(--twsa-inset-left)-var(--twsa-inset-right)-1rem)] flex-col items-start gap-1 [contain:paint] transition-[bottom,color,left] lg:bottom-14 lg:z-10"
      ref={containerRef}
    >
      {!isExtended && selectedEvent && (
        <ConstructionQueueBuilding
          readiness={getReadiness(selectedEvent)}
          buildingEvent={selectedEvent}
          isDragging={false}
          onCancel={cancelBuildingUpgradeQueueEntry}
        />
      )}
      {isExtended && (
        <>
          {totalCost}
          <ul className="flex max-w-full flex-col items-stretch gap-1 overflow-visible rounded-xs rounded-l-none border-border bg-background/80 p-1 shadow-xs transition-[background-color,border-color,color]">
            {slots.map((slot) => renderSlot(slot, true))}
          </ul>
        </>
      )}
      <ul className="flex max-w-full items-center gap-1 overflow-x-auto rounded-xs rounded-l-none border-border bg-background/80 p-1 shadow-xs transition-[background-color,border-color,color]">
        {visibleSlots.map((slot) => renderSlot(slot, false))}

        <li className="shrink-0">
          <button
            aria-expanded={isExtended}
            aria-label={
              isExtended
                ? t('Close construction queue')
                : t('Expand construction queue')
            }
            aria-description={
              hasShortfall
                ? t('Scheduled construction may lack resources')
                : undefined
            }
            className={clsx(
              'inline-flex flex-col items-center gap-0.5 rounded-xs border bg-muted px-0.5 py-1 text-muted-foreground transition-colors',
              hasShortfall ? 'border-destructive' : 'border-border',
            )}
            onClick={onToggle}
            type="button"
          >
            {isExtended ? (
              <LuChevronDown className="text-2xl" />
            ) : (
              <LuChevronUp className="text-2xl" />
            )}
            <span className="min-w-7 text-center text-xs font-semibold tabular-nums leading-none">
              {orderedEvents.length}/{MAX_BUILDING_QUEUE_LENGTH}
            </span>
          </button>
        </li>
      </ul>
    </aside>
  );
};

export const ConstructionQueue = () => {
  const { shouldShowSidebars } = useGameLayoutState();
  const [isExtended, setIsExtended] = useState<boolean>(false);

  if (!shouldShowSidebars) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <ConstructionQueueContent
        isExtended={isExtended}
        onClose={() => setIsExtended(false)}
        onToggle={() => setIsExtended((current) => !current)}
      />
    </Suspense>
  );
};
