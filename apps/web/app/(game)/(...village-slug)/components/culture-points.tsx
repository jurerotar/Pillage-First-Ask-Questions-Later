import { useTranslation } from 'react-i18next';
import { SectionContent } from 'app/(game)/(...village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(...village-slug)/components/countdown';
import { useCulturePointsProgress } from 'app/(game)/(...village-slug)/hooks/use-culture-points-progress';
import { Text } from 'app/components/text';
import { Progress } from 'app/components/ui/progress';
import { useIntl } from 'app/hooks/use-intl';

export const CulturePoints = () => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const {
    culturePoints,
    dailyProduction,
    availableCulturePoints,
    availableVillageCount,
    nextRequirement,
    nextRequirementAt,
    progress,
  } = useCulturePointsProgress();

  const points = formatNumber(Math.floor(availableCulturePoints));
  const target = formatNumber(nextRequirement);

  return (
    <SectionContent>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Text as="h2">{t('Culture points')}</Text>
        <span className="rounded-md bg-muted px-3 py-1 text-sm font-semibold tabular-nums">
          {t('{{used}} / {{total}} village slots', {
            used: formatNumber(culturePoints.villageCount),
            total: formatNumber(availableVillageCount),
          })}
        </span>
      </div>
      <div className="flex flex-col gap-2 tabular-nums">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="font-semibold">
            {points} / {target}
          </span>
          <span className="text-sm text-muted-foreground">
            {t('+{{daily}} / day (this village: +{{local}})', {
              daily: formatNumber(dailyProduction),
              local: formatNumber(
                culturePoints.currentVillageCulturePointsProduction,
              ),
            })}
          </span>
        </div>
        <Progress
          value={progress}
          className="border border-[#0d648e] bg-background [&_[data-slot=progress-indicator]]:bg-[linear-gradient(#b1e4ff,#24b4fd_60%,#1271a2)] h-2.5"
          aria-label={t('Culture points progress')}
          aria-valuetext={`${points} / ${target}`}
        />
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
          <span className="text-muted-foreground">
            {t('Next village slot (#{{number}})', {
              number: formatNumber(availableVillageCount + 1),
            })}
          </span>
          {nextRequirementAt !== null && (
            <Countdown
              endsAt={nextRequirementAt}
              className="font-semibold"
              role="timer"
              aria-label={t('Time remaining')}
            />
          )}
        </div>
      </div>
    </SectionContent>
  );
};
