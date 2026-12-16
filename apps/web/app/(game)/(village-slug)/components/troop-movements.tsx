import { clsx } from 'clsx';
import { Suspense, use, useMemo } from 'react';
import { Link } from 'react-router';
import type { TroopMovementCategory } from '@pillage-first/types/dtos/troop-movement';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useEventsByType } from 'app/(game)/(village-slug)/hooks/use-events-by-type';
import { useGameLayoutState } from 'app/(game)/(village-slug)/hooks/use-game-layout-state';
import { useVillageTroopMovementStats } from 'app/(game)/(village-slug)/hooks/use-village-troop-movement-stats';
import { GameLayoutContext } from 'app/(game)/(village-slug)/providers/game-layout-context';
import { Icon } from 'app/components/icon';
import { Separator } from 'app/components/ui/separator';

type TroopMovementProps = {
  type: TroopMovementCategory | 'huntingParty' | 'gatheringTrip';
  count: number;
  earliestResolvesAt: number;
  href?: string;
};

const TroopMovement = ({
  type,
  count,
  earliestResolvesAt,
  href,
}: TroopMovementProps) => {
  const content = (
    <div className="inline-flex gap-1 bg-background border-2 border-l-0 items-center rounded-r-xs border-white/80 dark:border-border/80 py-0.5 px-2 lg:py-1 shadow-sm font-semibold text-xs lg:text-base transition-colors">
      <span className="inline-flex gap-2 min-w-16">
        <Icon
          type={type}
          shouldShowTooltip={false}
          className={clsx(
            'size-4 lg:size-6',
            type === 'offensiveMovementIncoming' && 'animate-scale-pulse',
          )}
        />
        <Countdown endsAt={earliestResolvesAt} />
      </span>
      <Separator orientation="vertical" />
      <span className="inline-flex min-w-4 lg:min-w-6 justify-end">
        {count > 9 ? '9+' : count}
      </span>
    </div>
  );

  if (href) {
    return (
      <Link
        to={href}
        relative="path"
      >
        {content}
      </Link>
    );
  }

  return content;
};

const HuntersLodgeHuntMovement = () => {
  const { currentVillage } = useCurrentVillage();
  const { eventsByType: huntersLodgeHuntEvents } =
    useEventsByType('huntersLodgeHunt');

  const huntersLodge = useMemo(() => {
    return currentVillage.buildingFields.find(
      (field) => field.buildingId === 'HUNTERS_LODGE',
    );
  }, [currentVillage.buildingFields]);

  const huntersLodgeLink = useMemo(() => {
    return huntersLodge && huntersLodge.level >= 1
      ? `village/${huntersLodge.id}?tab=hunting-party`
      : undefined;
  }, [huntersLodge]);

  if (huntersLodgeHuntEvents.length === 0) {
    return null;
  }

  return (
    <TroopMovement
      type="huntingParty"
      count={huntersLodgeHuntEvents.length}
      earliestResolvesAt={huntersLodgeHuntEvents[0].resolvesAt}
      href={huntersLodgeLink}
    />
  );
};

const GatherersHutGatheringTripMovement = () => {
  const { currentVillage } = useCurrentVillage();
  const { eventsByType: gatherersHutGatheringTripEvents } = useEventsByType(
    'gatherersHutGatheringTrip',
  );

  const gatherersHut = useMemo(() => {
    return currentVillage.buildingFields.find(
      (field) => field.buildingId === 'GATHERERS_HUT',
    );
  }, [currentVillage.buildingFields]);

  const gatherersHutLink = useMemo(() => {
    return gatherersHut && gatherersHut.level >= 1
      ? `village/${gatherersHut.id}?tab=gathering-expedition`
      : undefined;
  }, [gatherersHut]);

  if (gatherersHutGatheringTripEvents.length === 0) {
    return null;
  }

  return (
    <TroopMovement
      type="gatheringTrip"
      count={gatherersHutGatheringTripEvents.length}
      earliestResolvesAt={gatherersHutGatheringTripEvents[0].resolvesAt}
      href={gatherersHutLink}
    />
  );
};

const TroopMovementsContent = () => {
  const { currentVillage } = useCurrentVillage();
  const stats = useVillageTroopMovementStats();
  const { areMobileDetailsVisible } = use(GameLayoutContext);

  const rallyPoint = useMemo(() => {
    return currentVillage.buildingFields.find((field) => field.id === 39);
  }, [currentVillage.buildingFields]);

  const rallyPointLink = useMemo(() => {
    return rallyPoint && rallyPoint.level >= 1
      ? 'village/39?tab=troop-movements'
      : undefined;
  }, [rallyPoint]);

  const findNewVillage = stats.get('findNewVillage');
  const adventure = stats.get('adventure');
  const deploymentOutgoing = stats.get('deploymentOutgoing');
  const deploymentIncoming = stats.get('deploymentIncoming');
  const offensiveMovementOutgoing = stats.get('offensiveMovementOutgoing');
  const offensiveMovementIncoming = stats.get('offensiveMovementIncoming');

  return (
    <aside
      className={clsx(
        areMobileDetailsVisible ? 'top-29' : 'top-25',
        'flex flex-col gap-1 lg:gap-2 fixed left-safe lg:top-40 z-20 transition-[left,top] ease-out',
      )}
    >
      {findNewVillage && (
        <TroopMovement
          {...findNewVillage}
          href={rallyPointLink}
        />
      )}
      {adventure && (
        <TroopMovement
          {...adventure}
          href={rallyPointLink}
        />
      )}
      <HuntersLodgeHuntMovement />
      <GatherersHutGatheringTripMovement />
      {deploymentOutgoing && (
        <TroopMovement
          {...deploymentOutgoing}
          href={rallyPointLink}
        />
      )}
      {deploymentIncoming && (
        <TroopMovement
          {...deploymentIncoming}
          href={rallyPointLink}
        />
      )}
      {offensiveMovementOutgoing && (
        <TroopMovement
          {...offensiveMovementOutgoing}
          href={rallyPointLink}
        />
      )}
      {offensiveMovementIncoming && (
        <TroopMovement
          {...offensiveMovementIncoming}
          href={rallyPointLink}
        />
      )}
    </aside>
  );
};

export const TroopMovements = () => {
  const { shouldShowSidebars } = useGameLayoutState();

  if (!shouldShowSidebars) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <TroopMovementsContent />
    </Suspense>
  );
};
