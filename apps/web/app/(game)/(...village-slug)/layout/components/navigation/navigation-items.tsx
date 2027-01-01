import { clsx } from 'clsx';
import {
  type ComponentProps,
  type PropsWithChildren,
  type ReactNode,
  Suspense,
} from 'react';
import { useTranslation } from 'react-i18next';
import { LuBookMarked, LuScrollText } from 'react-icons/lu';
import { PiPathBold } from 'react-icons/pi';
import { Link, NavLink, type NavLinkProps } from 'react-router';
import {
  AdventurePointsCounter,
  QuestsCounter,
  ReportsCounter,
} from 'app/(game)/(...village-slug)/layout/components/counters/navigation-counters';
import { TOOLTIP_DELAY_SHOW } from 'app/(game)/(...village-slug)/layout/constants';

type NavigationSideItemProps = ComponentProps<'span'> & {
  counter?: ReactNode;
};

export const NavigationSideItem = ({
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

type NavigationMainItemProps = Omit<NavLinkProps, 'children'> & {
  children: ReactNode;
};

const NavigationMainItem = ({ children, ...rest }: NavigationMainItemProps) => {
  return (
    <NavLink
      data-tooltip-id="general-tooltip"
      data-tooltip-class-name="hidden lg:flex"
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      tabIndex={0}
      className={({ isActive }) =>
        clsx(
          isActive
            ? 'before:from-[#7da100] before:to-[#c7e94f] lg:hover:before:from-[#728f00] lg:hover:before:to-[#b8dc45] after:from-[#5d7a00] after:to-[#8fb020] lg:hover:after:from-[#4a6100] lg:hover:after:to-[#738e1a]'
            : 'before:from-[#b8b2a9] before:to-[#f1f0ee] lg:hover:before:from-[#aba5a0] lg:hover:before:to-[#e8e7e5] after:from-[#2a2a2a] after:to-[#404040] lg:hover:after:from-[#222222] lg:hover:after:to-[#333333]',
          'relative isolate overflow-hidden size-13 lg:size-18 rounded-full flex items-center justify-center shadow-lg lg:shadow-none',
          'before:absolute before:inset-0 before:bg-linear-to-t before:transition-opacity before:content-[""]',
          'after:absolute after:inset-0 after:bg-linear-to-t after:opacity-0 after:transition-opacity after:content-[""]',
          'dark:before:opacity-0 dark:after:opacity-100 transition-transform transform-gpu active:scale-95',
        )
      }
      {...rest}
    >
      <span className="relative z-10 size-11 lg:size-15 overflow-hidden rounded-full flex items-center justify-center">
        {children}
      </span>
    </NavLink>
  );
};

type NavigationIllustrationProps = {
  page: 'resources' | 'village' | 'map';
};

const NavigationIllustration = ({ page }: NavigationIllustrationProps) => (
  <img
    // Images are served as immutable, so the URL has to change between releases
    src={`/illustrations/navigation/${page}.webp?v=${import.meta.env.VERSION}`}
    alt=""
    draggable={false}
    className="size-full select-none"
  />
);

export const QuestsNavigationItem = () => {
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

export const AdventuresNavigationItem = () => {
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

export const ReportsNavigationItem = () => {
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

export const ResourcesNavigationItem = () => {
  const { t } = useTranslation();

  return (
    <NavigationMainItem
      aria-label={t('Resources')}
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      data-tooltip-content={t('Resources')}
      to="resources"
      prefetch="render"
    >
      <NavigationIllustration page="resources" />
    </NavigationMainItem>
  );
};

export const VillageNavigationItem = () => {
  const { t } = useTranslation();

  return (
    <NavigationMainItem
      aria-label={t('Village')}
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      data-tooltip-content={t('Village')}
      to="village"
      prefetch="render"
    >
      <NavigationIllustration page="village" />
    </NavigationMainItem>
  );
};

export const MapNavigationItem = () => {
  const { t } = useTranslation();

  return (
    <NavigationMainItem
      aria-label={t('Map')}
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      data-tooltip-content={t('Map')}
      to="map"
      prefetch="intent"
    >
      <NavigationIllustration page="map" />
    </NavigationMainItem>
  );
};
