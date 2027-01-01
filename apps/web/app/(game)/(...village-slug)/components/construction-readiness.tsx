import { useTranslation } from 'react-i18next';
import { LuCircleAlert, LuClock, LuPackage } from 'react-icons/lu';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { useIntl } from 'app/hooks/use-intl';
import { formatDuration } from 'app/utils/time';
import type { ScheduledBuildingUpgradeReadiness } from '../utils/construction-readiness';

const useReadinessMessage = (readiness: ScheduledBuildingUpgradeReadiness) => {
  const { t } = useTranslation();
  const intl = useIntl();
  const { formatNumber } = intl;

  if (readiness.status === 'ready') {
    return readiness.reliesOnDeliveryAt === undefined
      ? null
      : t('Requires a delivery arriving at {{time}}.', {
          time: intl.dateTime.format(readiness.reliesOnDeliveryAt),
        });
  }

  if (readiness.status === 'cancelled-by-earlier-upgrade') {
    return t(
      'This upgrade will be cancelled if the earlier upgrade on this field cannot start.',
    );
  }

  const formatResources = ([wood, clay, iron, wheat]: number[]) =>
    intl.list.format(
      [
        wood && t('{{amount}} wood', { amount: formatNumber(wood) }),
        clay && t('{{amount}} clay', { amount: formatNumber(clay) }),
        iron && t('{{amount}} iron', { amount: formatNumber(iron) }),
        wheat && t('{{amount}} wheat', { amount: formatNumber(wheat) }),
      ].filter((part): part is string => typeof part === 'string'),
    );

  const shortfall = t('Missing when construction starts: {{resources}}.', {
    resources: formatResources(readiness.missingResources),
  });

  if (!readiness.lateDelivery) {
    return shortfall;
  }

  const { resources, lateBy } = readiness.lateDelivery;
  const delay =
    lateBy === 0
      ? t(
          'A delivery of {{resources}} is due at the same time and may arrive too late.',
          { resources: formatResources(resources) },
        )
      : t('A delivery of {{resources}} arrives {{time}} too late.', {
          resources: formatResources(resources),
          time: formatDuration(Math.ceil(lateBy / 1000) * 1000, intl),
        });

  return [shortfall, delay].join(' ');
};

type ReadinessDetailsProps = {
  readiness: ScheduledBuildingUpgradeReadiness;
  label?: string;
};

export const ConstructionReadiness = ({
  readiness,
  label,
}: {
  readiness: ScheduledBuildingUpgradeReadiness | undefined;
  label?: string;
}) => {
  const { t } = useTranslation();

  if (
    !readiness ||
    (readiness.status === 'ready' && readiness.reliesOnDeliveryAt === undefined)
  ) {
    return (
      label ?? (
        <LuClock
          aria-label={t('Scheduled construction')}
          className="shrink-0 text-sm text-muted-foreground"
        />
      )
    );
  }

  return (
    <ReadinessDetails
      readiness={readiness}
      label={label}
    />
  );
};

const ReadinessDetails = ({ readiness, label }: ReadinessDetailsProps) => {
  const message = useReadinessMessage(readiness);

  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        aria-label={message ?? label}
        className="inline-flex shrink-0 items-center gap-1"
      >
        {readiness.status === 'ready' ? (
          <LuPackage className="size-4 text-blue-500" />
        ) : (
          <LuCircleAlert className="size-4 text-destructive" />
        )}
        {label}
      </PopoverTrigger>
      <PopoverContent
        data-construction-readiness=""
        side="top"
        className="w-max max-w-[min(20rem,calc(100vw-2rem))] px-3 py-2 text-sm whitespace-normal"
      >
        {message}
      </PopoverContent>
    </Popover>
  );
};
