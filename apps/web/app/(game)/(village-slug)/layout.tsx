import { clsx } from 'clsx';
import {
  type ComponentProps,
  Fragment,
  memo,
  type PropsWithChildren,
  type ReactNode,
  Suspense,
  use,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { CiCircleList } from 'react-icons/ci';
import { FaHome } from 'react-icons/fa';
import { FaDiscord, FaGithub, FaSkull } from 'react-icons/fa6';
import { GiWheat } from 'react-icons/gi';
import { GoGraph } from 'react-icons/go';
import { HiStar } from 'react-icons/hi2';
import { LuBookMarked, LuScrollText } from 'react-icons/lu';
import { MdFace, MdOutlineHolidayVillage, MdSettings } from 'react-icons/md';
import { PiListChecks, PiPathBold } from 'react-icons/pi';
import { RiAuctionLine } from 'react-icons/ri';
import { RxExit } from 'react-icons/rx';
import {
  TbDotsVertical,
  TbGrave2,
  TbMap2,
  TbShield,
  TbShoe,
} from 'react-icons/tb';
import {
  Link,
  NavLink,
  type NavLinkProps,
  type ShouldRevalidateFunction,
  useLocation,
  useMatches,
  useOutlet,
  useViewTransitionState,
} from 'react-router';
import {
  calculateHeroAttributePoints,
  calculateHeroLevel,
} from '@pillage-first/game-assets/utils/hero';
import type { Resource } from '@pillage-first/types/models/resource';
import { formatNumber } from '@pillage-first/utils/format';
import { parseResourcesFromRFC } from '@pillage-first/utils/map';
import type { Route } from '@react-router/types/app/(game)/(village-slug)/+types/layout';
import { ConstructionQueue } from 'app/(game)/(village-slug)/components/construction-queue';
import { DeveloperToolsButton } from 'app/(game)/(village-slug)/components/developer-tools-button';
import { PreferencesUpdater } from 'app/(game)/(village-slug)/components/preferences-updater';
import { ResourceCounter } from 'app/(game)/(village-slug)/components/resource-counter';
import { Resources } from 'app/(game)/(village-slug)/components/resources';
import { TroopList } from 'app/(game)/(village-slug)/components/troop-list';
import { TroopMovements } from 'app/(game)/(village-slug)/components/troop-movements';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useCenterHorizontally } from 'app/(game)/(village-slug)/hooks/dom/use-center-horizontally';
import { useMediaQuery } from 'app/(game)/(village-slug)/hooks/dom/use-media-query';
import { useVillageSwitchNavigation } from 'app/(game)/(village-slug)/hooks/routes/use-village-switch-navigation';
import { useCollectableQuestCount } from 'app/(game)/(village-slug)/hooks/use-collectable-quest-count';
import { useCulturePointsProgress } from 'app/(game)/(village-slug)/hooks/use-culture-points-progress';
import { useHero } from 'app/(game)/(village-slug)/hooks/use-hero';
import { useHeroAdventures } from 'app/(game)/(village-slug)/hooks/use-hero-adventures';
import { usePrefetchTiles } from 'app/(game)/(village-slug)/hooks/use-map';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import { usePreferences } from 'app/(game)/(village-slug)/hooks/use-preferences';
import { useUnreadReportCount } from 'app/(game)/(village-slug)/hooks/use-unread-report-count';
import { CurrentVillageBuildingQueueContextProvider } from 'app/(game)/(village-slug)/providers/current-village-building-queue-provider';
import { CurrentVillageComputedEffectsContext } from 'app/(game)/(village-slug)/providers/current-village-computed-effects-context';
import { CurrentVillageComputedEffectsProvider } from 'app/(game)/(village-slug)/providers/current-village-computed-effects-provider';
import { CurrentVillageLiveResourcesProvider } from 'app/(game)/(village-slug)/providers/current-village-live-resources-provider';
import { GameLayoutContext } from 'app/(game)/(village-slug)/providers/game-layout-context';
import { GameLayoutProvider } from 'app/(game)/(village-slug)/providers/game-layout-provider';
import { VillageSlugProvider } from 'app/(game)/(village-slug)/providers/village-slug-provider';
import { GameStartupContentReady } from 'app/(game)/components/game-startup-splash';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Tooltip } from 'app/components/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from 'app/components/ui/dropdown-menu';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { Separator } from 'app/components/ui/separator';
import { Spinner } from 'app/components/ui/spinner';
import { useDialog } from 'app/hooks/use-dialog';
import { lazyWithRetry } from 'app/utils/imports';

const DeveloperToolsConsole = lazyWithRetry(async () => ({
  default: (
    await import('app/(game)/(village-slug)/components/developer-tools-console')
  ).DeveloperToolsConsole,
}));

const TOOLTIP_DELAY_SHOW = 500;

type CounterProps = {
  counter?: number;
};

const Counter = ({ counter }: CounterProps) => {
  if (!counter) {
    return null;
  }

  return (
    <span className="absolute size-5 lg:size-6 text-sm font-medium bg-background z-10 -top-2 lg:top-0 -right-2 lg:-right-3 rounded-full border lg:border-2 border-border shadow-md inline-flex justify-center items-center">
      {counter > 99 ? '99' : counter}
    </span>
  );
};

const ReportsCounter = () => {
  const count = useUnreadReportCount();
  return <Counter counter={count} />;
};

const AdventurePointsCounter = () => {
  const { available } = useHeroAdventures();
  return <Counter counter={available} />;
};

const QuestsCounter = () => {
  const { collectableQuestCount } = useCollectableQuestCount();
  return <Counter counter={collectableQuestCount} />;
};

type NavigationSideItemProps = ComponentProps<'span'> & {
  counter?: ReactNode;
};

const NavigationSideItem = ({
  children,
  className,
  counter,
  ...rest
}: PropsWithChildren<NavigationSideItemProps>) => {
  return (
    <span className="relative inline-flex">
      {counter}
      <span
        data-tooltip-id="general-tooltip"
        data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
        data-tooltip-class-name="hidden lg:flex"
        className={clsx(
          'bg-linear-to-t from-[#f2f2f2] to-[#ffffff] dark:from-muted/40 dark:to-muted/60',
          'flex items-center justify-center shadow-md rounded-md px-3 py-2 border border-[#f1f1f1] dark:border-border relative',
          'transition-[background-color,border-color,transform] active:scale-95 active:shadow-inner',
          'lg:size-12 lg:p-0 lg:rounded-full lg:shadow lg:border-0 lg:from-[#a3a3a3] lg:to-[#c8c8c8]',
          'lg:hover:from-[#9a9a9a] lg:hover:to-[#bfbfbf]',
          'lg:dark:from-[#404040] lg:dark:to-[#303030] lg:dark:hover:from-[#4a4a4a] lg:dark:hover:to-[#3a3a3a]',
          className,
        )}
        {...rest}
      >
        <span className="lg:size-10 lg:bg-background lg:rounded-full flex items-center justify-center">
          {children}
        </span>
      </span>
    </span>
  );
};

type PopulationLinkProps = {
  mobile?: boolean;
};

const PopulationLink = ({ mobile = false }: PopulationLinkProps) => {
  const { computedWheatProductionEffect } = use(
    CurrentVillageComputedEffectsContext,
  );

  const { population } = computedWheatProductionEffect;

  return (
    <Link
      to="statistics"
      className={
        mobile
          ? 'inline-flex items-center justify-between bg-background dark:bg-muted px-0.5 absolute top-0 left-8 h-4 w-9 rounded-full border border-[#f1f1f1] dark:border-border shadow-md'
          : 'flex gap-2 justify-center items-center rounded-sm border border-[#f1f1f1] dark:border-border p-1 my-1'
      }
    >
      <Icon
        type="population"
        shouldShowTooltip={false}
        className={mobile ? 'size-3' : 'min-w-4'}
      />
      <span
        className={clsx('text-foreground', mobile ? 'text-2xs' : 'text-sm')}
      >
        {formatNumber(population)}
      </span>
    </Link>
  );
};

const VillageOverviewDesktopItem = () => {
  const { t } = useTranslation();

  return (
    <NavLink
      to="overview"
      aria-label={t('Overview')}
      data-tooltip-content={t('Overview')}
      data-tooltip-id="general-tooltip"
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      tabIndex={0}
      className={clsx(
        'flex items-center justify-center shadow-md rounded-md p-1.5 border border-[#f1f1f1] dark:border-border relative',
        'transition-[background-color,border-color,transform] active:scale-95 active:shadow-inner',
      )}
    >
      <span className="rounded-md flex items-center justify-center">
        <CiCircleList className="text-xl" />
      </span>
    </NavLink>
  );
};

const MobileCulturePointsProgress = () => {
  const { t } = useTranslation();
  const { progress } = useCulturePointsProgress();
  const percentage = Math.floor(progress);

  return (
    <span
      title={t('Culture points progress')}
      className="inline-flex items-center justify-between gap-0.5 bg-background dark:bg-muted px-0.5 absolute bottom-0 left-8 h-4 min-w-9 rounded-full border border-[#f1f1f1] dark:border-border shadow-md"
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-muted rounded-full overflow-hidden"
      >
        <span
          className="absolute inset-0 bg-blue-500 origin-left transition-transform"
          style={{ transform: `scaleX(${progress / 100})` }}
        />
      </span>
      <Icon
        type="culturePoints"
        className="relative size-3 shrink-0"
        shouldShowTooltip={false}
      />
      <span className="relative text-2xs text-white text-shadow-lg tabular-nums">
        {percentage}%
      </span>
    </span>
  );
};

const DesktopCulturePointsProgress = () => {
  const { t } = useTranslation();
  const { progress } = useCulturePointsProgress();

  return (
    <span
      title={t('Culture points progress')}
      className="inline-flex items-center justify-center gap-2 rounded-sm border border-[#f1f1f1] dark:border-border p-1 my-1"
    >
      <Icon
        type="culturePoints"
        className="size-4 shrink-0"
        shouldShowTooltip={false}
      />
      <span className="text-foreground text-sm tabular-nums">
        {Math.floor(progress)}%
      </span>
    </span>
  );
};

const VillageOverviewMobileItem = () => {
  const { t } = useTranslation();
  return (
    <div className="relative">
      <Link
        to="overview"
        className="flex items-center justify-center shadow-md rounded-full p-2.5 border border-[#f1f1f1] dark:border-border relative bg-linear-to-t from-[#f2f2f2] to-[#ffffff] dark:from-muted/40 dark:to-muted/60 transition-[background-color,border-color,transform] active:scale-95"
        aria-label={t('Village overview')}
      >
        <span className="flex items-center justify-center">
          <PiListChecks className="text-2xl" />
        </span>
        <Suspense fallback={null}>
          <MobileCulturePointsProgress />
        </Suspense>
      </Link>
      <PopulationLink mobile />
    </div>
  );
};

const HeroNavigationItem = () => {
  const { t } = useTranslation();
  const { hero, isHeroAlive, health, experience } = useHero();

  const { level, percentToNextLevel } = calculateHeroLevel(experience);

  let selectedAttributeCount = 0;

  for (const attribute of Object.values(hero?.selectableAttributes ?? {})) {
    selectedAttributeCount += attribute;
  }

  // Each level gets you 4 selectable attributes to pick. Show icon if user has currently selected less than total possible.
  const isLevelUpAvailable =
    calculateHeroAttributePoints(level) > selectedAttributeCount;

  return (
    <Link
      to="hero"
      tabIndex={0}
      className="flex items-center justify-center shadow-md rounded-full p-2.5 border border-[#f1f1f1] dark:border-border relative bg-linear-to-t from-[#f2f2f2] to-[#ffffff] dark:from-muted/40 dark:to-muted/60 transition-[background-color,border-color,transform] active:scale-95"
      aria-label={t('Hero')}
    >
      <span className="lg:size-10 flex items-center justify-center">
        {isHeroAlive && <MdFace className="text-2xl" />}
        {!isHeroAlive && <FaSkull className="text-2xl" />}
      </span>
      {isLevelUpAvailable && (
        <span className="absolute text-center size-4 bg-background dark:bg-muted top-0 -right-1.5 rounded-full border border-[#f1f1f1] dark:border-border shadow-md">
          <HiStar className="text-yellow-300 text-sm" />
        </span>
      )}
      <span className="absolute size-4 bg-background dark:bg-muted bottom-0 -right-1.5 rounded-full border border-[#f1f1f1] dark:border-border shadow-md inline-flex justify-center items-center">
        {isHeroAlive && (
          <>
            {hero.status.type === 'stationed' && (
              <FaHome className="text-gray-500 text-xs" />
            )}
            {hero.status.type === 'reinforcing' && (
              <TbShield className="text-gray-500 text-xs" />
            )}
            {(hero.status.type === 'travel' ||
              hero.status.type === 'adventure') && (
              <TbShoe className="text-gray-500 text-xs" />
            )}
          </>
        )}
        {!isHeroAlive && <TbGrave2 className="text-gray-500 text-xs" />}
      </span>
      <span className="inline-flex items-center justify-center absolute top-0 right-8 h-4 w-9 rounded-full border border-[#f1f1f1] dark:border-border shadow-md">
        <span className="relative inline-flex size-full bg-muted rounded-full overflow-hidden">
          <span
            className={clsx(
              'absolute top-0 left-0 w-full h-full origin-left transition-transform',
              health === 100 ? 'rounded-full' : 'rounded-l-full',
              health > 50
                ? 'bg-green-500'
                : health > 20
                  ? 'bg-orange-500'
                  : 'bg-red-500',
            )}
            style={{
              transform: `scaleX(${health / 100})`,
            }}
          />
        </span>
        <span className="absolute absolute-centering text-2xs text-white text-shadow-lg">
          {health}%
        </span>
      </span>
      <span className="inline-flex items-center justify-center absolute bottom-0 right-8 h-4 w-9 rounded-full border border-[#f1f1f1] dark:border-border shadow-md">
        <span className="relative inline-flex size-full bg-muted rounded-full overflow-hidden">
          <span
            className={clsx(
              'absolute top-0 left-0 w-full h-full bg-blue-500 origin-left transition-transform',
              percentToNextLevel === 100 ? 'rounded-full' : 'rounded-l-full',
            )}
            style={{
              transform: `scaleX(${percentToNextLevel / 100})`,
            }}
          />
        </span>
        <span className="absolute absolute-centering text-2xs text-white text-shadow-lg">
          {percentToNextLevel}%
        </span>
      </span>
    </Link>
  );
};

const DesktopTopRowItem = ({
  children,
  ...rest
}: PropsWithChildren<ComponentProps<'button'>>) => {
  return (
    <button
      data-tooltip-id="general-tooltip"
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      data-tooltip-class-name="hidden lg:flex"
      type="button"
      className="
        px-3 py-0.5 border-2 border-white rounded-sm bg-linear-to-t bg-card
        flex items-center justify-center
        transition-[background-color,border-color,transform] active:scale-95 active:shadow-inner
        lg:hover:bg-gray-50 dark:border-border dark:lg:hover:bg-muted
      "
      {...rest}
    >
      {children}
    </button>
  );
};

type NavigationMainItemProps = Omit<NavLinkProps, 'children'> & {
  children: ReactNode;
};

const NavigationMainItem = ({ children, ...rest }: NavigationMainItemProps) => {
  const matches = useMatches();
  const isSwitchingViews = matches.some(
    ({ id }) =>
      ['resources-page', 'village-page'].includes(id) &&
      id !== `${rest.to}-page`,
  );

  return (
    <NavLink
      viewTransition={isSwitchingViews}
      data-tooltip-id="general-tooltip"
      data-tooltip-class-name="hidden lg:flex"
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      tabIndex={0}
      className={({ isActive }) =>
        clsx(
          isActive
            ? 'before:from-[#7da100] before:to-[#c7e94f] lg:hover:before:from-[#728f00] lg:hover:before:to-[#b8dc45] after:from-[#5d7a00] after:to-[#8fb020] lg:hover:after:from-[#4a6100] lg:hover:after:to-[#738e1a]'
            : 'before:from-[#b8b2a9] before:to-[#f1f0ee] lg:hover:before:from-[#aba5a0] lg:hover:before:to-[#e8e7e5] after:from-[#2a2a2a] after:to-[#404040] lg:hover:after:from-[#222222] lg:hover:after:to-[#333333]',
          'relative isolate overflow-hidden size-14 lg:size-18 rounded-full flex items-center justify-center shadow-lg lg:shadow-none',
          'before:absolute before:inset-0 before:bg-linear-to-t before:transition-opacity before:content-[""]',
          'after:absolute after:inset-0 after:bg-linear-to-t after:opacity-0 after:transition-opacity after:content-[""]',
          'dark:before:opacity-0 dark:after:opacity-100 transition-transform transform-gpu active:scale-95',
        )
      }
      {...rest}
    >
      <span className="relative z-10 size-12 lg:size-15 bg-background rounded-full flex items-center justify-center">
        {children}
      </span>
    </NavLink>
  );
};

const QuestsNavigationItem = () => {
  const { t } = useTranslation();

  return (
    <Link
      to="quests"
      aria-label={t('Quests')}
    >
      <NavigationSideItem
        data-tooltip-content={t('Quests')}
        counter={
          <Suspense fallback={null}>
            <QuestsCounter />
          </Suspense>
        }
      >
        <LuBookMarked className="text-2xl" />
      </NavigationSideItem>
    </Link>
  );
};

const AdventuresNavigationItem = () => {
  const { t } = useTranslation();

  return (
    <Link
      to="hero?tab=adventures"
      aria-label={t('Adventures')}
    >
      <NavigationSideItem
        data-tooltip-content={t('Adventures')}
        counter={
          <Suspense fallback={null}>
            <AdventurePointsCounter />
          </Suspense>
        }
      >
        <PiPathBold className="text-2xl" />
      </NavigationSideItem>
    </Link>
  );
};

const ReportsNavigationItem = () => {
  const { t } = useTranslation();

  return (
    <Link
      to="reports"
      aria-label={t('Reports')}
    >
      <NavigationSideItem
        data-tooltip-content={t('Reports')}
        counter={
          <Suspense fallback={null}>
            <ReportsCounter />
          </Suspense>
        }
      >
        <LuScrollText className="text-2xl" />
      </NavigationSideItem>
    </Link>
  );
};

const ResourcesNavigationItem = () => {
  const { t } = useTranslation();

  return (
    <NavigationMainItem
      aria-label={t('Resources')}
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      data-tooltip-content={t('Resources')}
      to="resources"
      prefetch="render"
    >
      <GiWheat className="text-3xl" />
    </NavigationMainItem>
  );
};

const VillageNavigationItem = () => {
  const { t } = useTranslation();

  return (
    <NavigationMainItem
      aria-label={t('Village')}
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      data-tooltip-content={t('Village')}
      to="village"
      prefetch="render"
    >
      <MdOutlineHolidayVillage className="text-3xl" />
    </NavigationMainItem>
  );
};

const MapNavigationItem = () => {
  const prefetchTiles = usePrefetchTiles();
  const { t } = useTranslation();

  return (
    <NavigationMainItem
      aria-label={t('Map')}
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      data-tooltip-content={t('Map')}
      to="map"
      prefetch="render"
      onPointerDown={prefetchTiles}
    >
      <TbMap2 className="text-3xl" />
    </NavigationMainItem>
  );
};

const ResourceCounters = () => {
  const { t } = useTranslation();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
  const { areMobileDetailsVisible, setAreMobileDetailsVisible } =
    use(GameLayoutContext);
  const showDetails = isWiderThanLg || areMobileDetailsVisible;

  const counters = (
    <div className="flex w-full lg:border-none py-0.5 mx-auto gap-1 lg:gap-2">
      {(['wood', 'clay', 'iron', 'wheat'] satisfies Resource[]).map(
        (resource: Resource, index) => (
          <Fragment key={resource}>
            <ResourceCounter
              resource={resource}
              showDetails={showDetails}
            />
            {index !== 3 && <span className="w-0.5 h-full bg-border" />}
          </Fragment>
        ),
      )}
    </div>
  );

  if (isWiderThanLg) {
    return counters;
  }

  return (
    <button
      type="button"
      aria-label={t('Resources')}
      aria-expanded={areMobileDetailsVisible}
      className="flex w-full rounded-sm text-left"
      onClick={() => {
        setAreMobileDetailsVisible((value) => !value);
      }}
    >
      {counters}
    </button>
  );
};

const VillageSelect = () => {
  const { t } = useTranslation();
  const { navigateToVillage } = useVillageSwitchNavigation();
  const { playerVillages } = usePlayerVillageListing();
  const { currentVillage } = useCurrentVillage();
  const { x: currentVillageX, y: currentVillageY } = currentVillage.coordinates;
  const currentVillageLabel = `${currentVillage.name} (${currentVillageX}|${currentVillageY})`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        title={t('Village select')}
        aria-label={t('Village select')}
        className="flex flex-1"
      >
        <span className="truncate">{currentVillageLabel}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuRadioGroup value={currentVillage.slug}>
          {playerVillages.map(
            ({ slug, name, id, coordinates, resourceFieldComposition }) => {
              const { x, y } = coordinates;
              const formattedId = `${x}|${y}`;
              const resources = parseResourcesFromRFC(resourceFieldComposition);
              const textValue = `${name} (${formattedId}) | ${resources.join('-')}`;

              return (
                <DropdownMenuRadioItem
                  key={id}
                  closeOnClick
                  label={textValue}
                  value={slug}
                  onClick={() => {
                    void navigateToVillage(slug);
                  }}
                >
                  <Text
                    as="span"
                    className="flex min-w-0 flex-col gap-0.5 text-xs sm:text-sm"
                  >
                    <span className="truncate font-medium">
                      {name} ({formattedId})
                    </span>
                    <span className="inline-flex gap-2 text-muted-foreground">
                      <Resources
                        iconClassName="size-3.5"
                        resources={resources}
                      />
                    </span>
                  </Text>
                </DropdownMenuRadioItem>
              );
            },
          )}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

type TopNavigationProps = {
  onDeveloperToolsToggle: () => void;
};

const TopNavigation = ({ onDeveloperToolsToggle }: TopNavigationProps) => {
  const { t } = useTranslation();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
  const { preferences } = usePreferences();

  return (
    <header className="flex flex-col w-full px-safe-or-2 pb-1 lg:px-safe lg:py-0 relative bg-linear-to-r from-gray-200 via-white to-gray-200 dark:from-muted/60 dark:via-card dark:to-muted/60">
      {isWiderThanLg && (
        <div className="flex-col hidden lg:flex shadow-sm bg-card">
          <div className="hidden lg:flex w-full bg-muted py-1">
            <nav className="hidden lg:flex justify-between container mx-auto px-2">
              <ul className="flex gap-1">
                <li>
                  <Link
                    target="_blank"
                    to="https://github.com/jurerotar/Pillage-First-Ask-Questions-Later"
                  >
                    <DesktopTopRowItem>
                      <span className="inline-flex gap-2 items-center">
                        <FaGithub className="text-xl text-[#24292e] dark:text-white" />
                        <span className="text-sm font-semibold hidden xl:inline-flex text-[#24292e] dark:text-white">
                          GitHub
                        </span>
                      </span>
                    </DesktopTopRowItem>
                  </Link>
                </li>
                <li>
                  <Link
                    className="bg-[#7289da]"
                    target="_blank"
                    to="https://discord.com/invite/Ep7NKVXUZA"
                  >
                    <DesktopTopRowItem>
                      <span className="inline-flex gap-2 items-center">
                        <FaDiscord className="text-xl text-[#7289da]" />
                        <span className="text-sm font-semibold hidden xl:inline-flex text-[#7289da]">
                          Discord
                        </span>
                      </span>
                    </DesktopTopRowItem>
                  </Link>
                </li>
              </ul>
              <ul className="flex gap-1">
                {preferences.isDeveloperToolsConsoleEnabled && (
                  <li>
                    <DesktopTopRowItem
                      aria-label={t('Developer tools')}
                      data-tooltip-content={t('Developer tools')}
                      onClick={onDeveloperToolsToggle}
                    >
                      <DeveloperToolsButton className="text-purple-600 border-purple-500 size-5" />
                    </DesktopTopRowItem>
                  </li>
                )}

                <li>
                  <Link to="statistics">
                    <DesktopTopRowItem
                      aria-label={t('Statistics')}
                      data-tooltip-content={t('Statistics')}
                    >
                      <GoGraph className="text-xl" />
                    </DesktopTopRowItem>
                  </Link>
                </li>
                <li>
                  <Link to="preferences">
                    <DesktopTopRowItem
                      aria-label={t('Preferences')}
                      data-tooltip-content={t('Preferences')}
                    >
                      <MdSettings className="text-xl" />
                    </DesktopTopRowItem>
                  </Link>
                </li>
                <li>
                  <Link to="/game-worlds">
                    <DesktopTopRowItem
                      aria-label={t('Logout')}
                      data-tooltip-content={t('Logout')}
                    >
                      <RxExit className="text-xl text-red-500" />
                    </DesktopTopRowItem>
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
          <div className="flex justify-between container mx-auto px-2">
            <div className="flex flex-1 items-center gap-2">
              <Suspense fallback={null}>
                <VillageSelect />
              </Suspense>
              <VillageOverviewDesktopItem />
            </div>
            <nav className="pointer-events-none flex flex-4 justify-center w-fit lg:-translate-y-5 max-h-11 pt-1 [&_a]:pointer-events-auto">
              <ul className="hidden lg:flex gap-3 justify-center items-center">
                <li>
                  <ReportsNavigationItem />
                </li>
                <li>
                  <QuestsNavigationItem />
                </li>
                <li>
                  <ul className="flex mx-1">
                    <li>
                      <ResourcesNavigationItem />
                    </li>
                    <li className="z-2 -mx-2">
                      <VillageNavigationItem />
                    </li>
                    <li>
                      <MapNavigationItem />
                    </li>
                  </ul>
                </li>
                <li>
                  <AdventuresNavigationItem />
                </li>
                <li>
                  <Link
                    to="hero?tab=auctions"
                    aria-label={t('Auctions')}
                  >
                    <NavigationSideItem data-tooltip-content={t('Auctions')}>
                      <RiAuctionLine className="text-xl" />
                    </NavigationSideItem>
                  </Link>
                </li>
              </ul>
            </nav>
            <div className="flex flex-1 justify-end gap-2">
              <PopulationLink />
              <Suspense fallback={null}>
                <DesktopCulturePointsProgress />
              </Suspense>
            </div>
          </div>
        </div>
      )}
      {!isWiderThanLg && (
        <div className="flex justify-between items-center text-center lg:hidden h-14 w-full max-w-xl mx-auto gap-8">
          <VillageOverviewMobileItem />
          <VillageSelect />
          <HeroNavigationItem />
        </div>
      )}
      <div className="flex relative rounded-md lg:rounded-t-none px-2 lg:absolute top-full lg:-bottom-16 left-1/2 -translate-x-1/2 bg-card max-w-xl w-full lg:z-5 shadow-lg dark:shadow-none">
        <ResourceCounters />
      </div>
    </header>
  );
};

type MobileBottomNavigationProps = {
  onDeveloperToolsToggle: () => void;
};

const MobileMoreNavigation = () => {
  const { t } = useTranslation();
  const itemClassName =
    'flex w-full items-center gap-3 rounded-sm px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:bg-muted focus-visible:outline-none transition-colors';

  return (
    <Popover>
      <PopoverTrigger
        aria-label={t('More')}
        title={t('More')}
      >
        <NavigationSideItem>
          <TbDotsVertical className="text-2xl" />
        </NavigationSideItem>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="top"
        sideOffset={8}
        className="w-52 p-1"
      >
        <nav aria-label={t('More')}>
          <PopoverClose
            nativeButton={false}
            render={
              <Link
                to="statistics"
                className={itemClassName}
              >
                <GoGraph className="text-xl" />
                <span>{t('Statistics')}</span>
              </Link>
            }
          />
          <PopoverClose
            nativeButton={false}
            render={
              <Link
                to="preferences"
                className={itemClassName}
              >
                <MdSettings className="text-xl" />
                <span>{t('Preferences')}</span>
              </Link>
            }
          />
          <PopoverClose
            nativeButton={false}
            render={
              <Link
                to="/game-worlds"
                className={itemClassName}
              >
                <RxExit className="text-xl text-red-500" />
                <span>{t('Logout')}</span>
              </Link>
            }
          />
          <Separator
            orientation="horizontal"
            className=""
          />
          <PopoverClose
            nativeButton={false}
            render={
              <Link
                target="_blank"
                to="https://github.com/jurerotar/Pillage-First-Ask-Questions-Later"
                className={itemClassName}
              >
                <FaGithub className="text-xl text-[#24292e] dark:text-white" />
                <span>GitHub</span>
              </Link>
            }
          />
        </nav>
      </PopoverContent>
    </Popover>
  );
};

const MobileBottomNavigation = ({
  onDeveloperToolsToggle,
}: MobileBottomNavigationProps) => {
  const { t } = useTranslation();
  const { preferences } = usePreferences();

  const container = useRef<HTMLDivElement>(null);
  const centeredElement = useRef<HTMLLIElement>(null);

  useCenterHorizontally(container, centeredElement);

  // Basically, fixed header, overflow-x & translate-y do not work together at all.
  // There's always either non-working scroll or elements being cut. The way it works now is that technically, nothing is overflowing with translate,
  // we just have a transparent container and some very hacky gradient to make it look like it works.
  // There's also massive Tailwind brain rot on display here. :S
  return (
    <header className="isolate lg:hidden fixed bottom-0 left-0 z-20 w-full px-safe pb-safe-or-8 [contain:paint] transition-[bottom] before:pointer-events-none before:absolute before:inset-0 before:bg-[linear-gradient(0deg,rgba(255,255,255,1)_0%,rgba(232,232,232,1)_83%,rgba(255,255,255,1)_83.1%,rgba(255,255,255,1)_84%,rgba(255,255,255,0)_84.1%,rgba(255,255,255,0)_100%)] before:transition-opacity after:pointer-events-none after:absolute after:inset-0 after:bg-[linear-gradient(0deg,var(--background)_0%,var(--card)_83%,var(--background)_83.1%,var(--background)_84%,transparent_84.1%,transparent_100%)] after:opacity-0 after:transition-opacity dark:before:opacity-0 dark:after:opacity-100">
      <nav
        ref={container}
        className="relative z-10 flex flex-col w-full overflow-x-scroll scrollbar-hidden"
      >
        <ul className="flex w-fit gap-2 justify-between items-center px-2 pt-5 pb-2 mx-auto">
          <li>
            <Link
              target="_blank"
              to="https://discord.com/invite/Ep7NKVXUZA"
              aria-label="Discord"
              title="Discord"
            >
              <NavigationSideItem>
                <FaDiscord className="text-2xl text-[#7289da]" />
              </NavigationSideItem>
            </Link>
          </li>
          <li>
            <Separator orientation="vertical" />
          </li>
          <li>
            <AdventuresNavigationItem />
          </li>
          <li>
            <QuestsNavigationItem />
          </li>
          <li>
            <ul className="flex -translate-y-3 mx-1">
              <li>
                <ResourcesNavigationItem />
              </li>
              <li
                className="z-2 -mx-2"
                ref={centeredElement}
              >
                <VillageNavigationItem />
              </li>
              <li>
                <MapNavigationItem />
              </li>
            </ul>
          </li>
          <li>
            <ReportsNavigationItem />
          </li>
          {preferences.isDeveloperToolsConsoleEnabled && (
            <li>
              <button
                type="button"
                aria-label={t('Developer tools')}
                onClick={onDeveloperToolsToggle}
              >
                <NavigationSideItem>
                  <DeveloperToolsButton className="text-purple-600 border-purple-500 size-6" />
                </NavigationSideItem>
              </button>
            </li>
          )}
          <li>
            <MobileMoreNavigation />
          </li>
        </ul>
      </nav>
    </header>
  );
};

const PageFallback = () => {
  return (
    <div className="flex items-center justify-center h-[calc(100vh-12rem)] lg:h-[calc(100vh-4.75rem)]">
      <Spinner className="size-16" />
    </div>
  );
};

export const clientLoader = async ({ params }: Route.ClientLoaderArgs) => {
  const { villageSlug } = params;

  return {
    villageSlug,
  };
};

export const shouldRevalidate: ShouldRevalidateFunction = ({
  currentParams,
  nextParams,
}) => {
  return currentParams.villageSlug !== nextParams.villageSlug;
};

// Keep the map in the same React tree slot until its exit animation finishes.
const GameOutlet = () => {
  const outlet = useOutlet();
  const { key } = useLocation();
  const page = useMatches().at(-1)?.id;
  const onMap = page === 'map-page';
  const canZoom = page === 'village-page' || page === 'resources-page';
  const [previous, setPrevious] = useState({
    key,
    onMap,
    map: onMap ? outlet : null,
  });

  if (previous.key !== key) {
    setPrevious({
      key,
      onMap,
      map: onMap ? outlet : previous.onMap && canZoom ? previous.map : null,
    });
  }

  const exiting = !onMap && previous.map !== null;
  useEffect(() => {
    if (!exiting) {
      return;
    }
    // Also release the grid if the browser cancels or disables the animation.
    const timeout = window.setTimeout(() => {
      setPrevious((current) => ({ ...current, map: null }));
    }, 500);
    return () => window.clearTimeout(timeout);
  }, [exiting]);

  return (
    <>
      {(onMap || exiting) && (
        <div
          data-map-exit={exiting ? page : undefined}
          inert={exiting}
          onAnimationEnd={(event) => {
            if (
              exiting &&
              event.target instanceof Element &&
              event.target.matches('[data-map-layer]')
            ) {
              setPrevious((current) => ({ ...current, map: null }));
            }
          }}
        >
          {onMap ? outlet : previous.map}
        </div>
      )}
      {!onMap && outlet}
    </>
  );
};

const GameLayout = memo<Route.ComponentProps>(
  ({ params }) => {
    const { villageSlug } = params;
    const transitioningWithMap = useViewTransitionState('map');
    const transitioningWithVillage = useViewTransitionState('village');
    const isMapPage = useMatches().some(({ id }) => id === 'map-page');
    const { key } = useLocation();
    const [settledKey, setSettledKey] = useState(key);
    const transitioning = transitioningWithMap || transitioningWithVillage;
    // History navigation can replay a transition when leaving the map.
    const enteringView =
      transitioning &&
      key !== settledKey &&
      (!transitioningWithMap || isMapPage);
    useEffect(() => {
      if (!transitioning) {
        setSettledKey(key);
      }
    }, [key, transitioning]);
    const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
    const {
      isOpen: isDeveloperToolsOpen,
      hasOpened: hasDeveloperToolsOpened,
      toggleModal: toggleDeveloperTools,
    } = useDialog();

    return (
      <div
        className="[-webkit-touch-callout:none]"
        data-capture-view={transitioning && key === settledKey && !isMapPage}
        data-entering-view={enteringView}
        data-double-zoom={transitioningWithMap && transitioningWithVillage}
      >
        <VillageSlugProvider villageSlug={villageSlug}>
          <CurrentVillageComputedEffectsProvider>
            <CurrentVillageLiveResourcesProvider>
              <CurrentVillageBuildingQueueContextProvider>
                <GameLayoutProvider>
                  <Tooltip
                    id="general-tooltip"
                    className="text-xs!"
                  />
                  <TopNavigation
                    onDeveloperToolsToggle={toggleDeveloperTools}
                  />
                  <TroopMovements />
                  <Suspense fallback={<PageFallback />}>
                    <GameOutlet />
                    <GameStartupContentReady />
                  </Suspense>
                  <ConstructionQueue />
                  <TroopList />
                  {!isWiderThanLg && (
                    <MobileBottomNavigation
                      onDeveloperToolsToggle={toggleDeveloperTools}
                    />
                  )}
                  <PreferencesUpdater />
                  {hasDeveloperToolsOpened && (
                    <Suspense fallback={null}>
                      <DeveloperToolsConsole
                        isOpen={isDeveloperToolsOpen}
                        onOpenChange={toggleDeveloperTools}
                      />
                    </Suspense>
                  )}
                </GameLayoutProvider>
              </CurrentVillageBuildingQueueContextProvider>
            </CurrentVillageLiveResourcesProvider>
          </CurrentVillageComputedEffectsProvider>
        </VillageSlugProvider>
      </div>
    );
  },
  (prev, next) => {
    return prev.params.villageSlug === next.params.villageSlug;
  },
);

export default GameLayout;
