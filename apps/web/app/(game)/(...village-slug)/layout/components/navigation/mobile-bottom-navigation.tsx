import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FaDiscord, FaGithub } from 'react-icons/fa6';
import { GoGraph } from 'react-icons/go';
import { MdSettings } from 'react-icons/md';
import { RxExit } from 'react-icons/rx';
import { TbDotsVertical } from 'react-icons/tb';
import { Link } from 'react-router';
import { useCenterHorizontally } from 'app/(game)/(...village-slug)/hooks/dom/use-center-horizontally';
import { usePreferences } from 'app/(game)/(...village-slug)/hooks/use-preferences';
import { DeveloperToolsButton } from 'app/(game)/(...village-slug)/layout/components/developer-tools/developer-tools-button';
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
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { Separator } from 'app/components/ui/separator';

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

export const MobileBottomNavigation = ({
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
