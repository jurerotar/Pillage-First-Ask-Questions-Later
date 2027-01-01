import { type ComponentProps, type PropsWithChildren, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { FaDiscord, FaGithub } from 'react-icons/fa6';
import { GoGraph } from 'react-icons/go';
import { MdSettings } from 'react-icons/md';
import { RiAuctionLine } from 'react-icons/ri';
import { RxExit } from 'react-icons/rx';
import { Link } from 'react-router';
import { ResourceCounters } from 'app/(game)/(...village-slug)/layout/components/counters/resource-counters';
import { DeveloperToolsButton } from 'app/(game)/(...village-slug)/layout/components/developer-tools/developer-tools-button';
import { HeroNavigationItem } from 'app/(game)/(...village-slug)/layout/components/navigation/hero-navigation-item';
import {
  AdventuresNavigationItem,
  MapNavigationItem,
  NavigationSideItem,
  QuestsNavigationItem,
  ReportsNavigationItem,
  ResourcesNavigationItem,
  VillageNavigationItem,
} from 'app/(game)/(...village-slug)/layout/components/navigation/navigation-items';
import {
  DesktopCulturePointsProgress,
  PopulationLink,
  VillageOverviewDesktopItem,
  VillageOverviewMobileItem,
} from 'app/(game)/(...village-slug)/layout/components/village-overview/village-overview';
import { VillageSelect } from 'app/(game)/(...village-slug)/layout/components/village-overview/village-select';
import { TOOLTIP_DELAY_SHOW } from 'app/(game)/(...village-slug)/layout/constants';
import { usePreferences } from 'app/(game)/hooks/use-preferences';
import { useMediaQuery } from 'app/hooks/use-media-query';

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

type TopNavigationProps = {
  onDeveloperToolsToggle: () => void;
};

export const TopNavigation = ({
  onDeveloperToolsToggle,
}: TopNavigationProps) => {
  const { t } = useTranslation();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
  const { preferences } = usePreferences();

  return (
    <header className="flex flex-col w-full px-safe-or-2 pb-1 lg:px-safe lg:py-0 relative bg-linear-to-r from-muted via-card to-muted lg:border-b lg:border-border dark:from-muted/60 dark:via-card dark:to-muted/60">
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
                      <GoGraph className="text-xl text-primary" />
                    </DesktopTopRowItem>
                  </Link>
                </li>
                <li>
                  <Link to="preferences">
                    <DesktopTopRowItem
                      aria-label={t('Preferences')}
                      data-tooltip-content={t('Preferences')}
                    >
                      <MdSettings className="text-xl text-primary" />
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
