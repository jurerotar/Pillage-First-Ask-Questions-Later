import { clsx } from 'clsx';
import { Suspense, use } from 'react';
import { useTranslation } from 'react-i18next';
import { CiCircleList } from 'react-icons/ci';
import { PiListChecks } from 'react-icons/pi';
import { Link, NavLink } from 'react-router';
import { useCulturePointsProgress } from 'app/(game)/(...village-slug)/hooks/use-culture-points-progress';
import { TOOLTIP_DELAY_SHOW } from 'app/(game)/(...village-slug)/layout/constants';
import { CurrentVillageComputedEffectsContext } from 'app/(game)/(...village-slug)/providers/current-village-computed-effects-context';
import { Icon } from 'app/components/icon';
import { useIntl } from 'app/hooks/use-intl';

type PopulationLinkProps = {
  mobile?: boolean;
};

export const PopulationLink = ({ mobile = false }: PopulationLinkProps) => {
  const { formatNumber } = useIntl();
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

export const VillageOverviewDesktopItem = () => {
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
        'flex items-center justify-center bg-transparent rounded-md p-1.5 border border-[#f1f1f1] dark:border-border relative',
        'transition-[background-color,border-color,transform] active:scale-95',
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
      <span className="relative text-2xs text-foreground dark:text-shadow-lg tabular-nums">
        {percentage}%
      </span>
    </span>
  );
};

export const DesktopCulturePointsProgress = () => {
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

export const VillageOverviewMobileItem = () => {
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
