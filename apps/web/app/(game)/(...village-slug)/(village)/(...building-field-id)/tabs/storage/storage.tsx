import { clsx } from 'clsx';
import { use } from 'react';
import { useTranslation } from 'react-i18next';
import type { VillageStorageResourceDto } from '@pillage-first/types/dtos/village';
import { BuildingFieldContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import { Bookmark } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/bookmark';
import { useVillageStorage } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/storage/hooks/use-village-storage';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(...village-slug)/components/countdown';
import { useCalculatedResource } from 'app/(game)/(...village-slug)/hooks/use-calculated-resource';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { useIntl } from 'app/hooks/use-intl';

const granaryBuildingIds = new Set(['GRANARY', 'GREAT_GRANARY']);

const segmentColors = {
  stored: 'bg-resource-bar-green',
  gathering: 'bg-linear-to-b from-sky-300 via-sky-300 via-40% to-sky-700',
  marketplace:
    'bg-linear-to-b from-amber-300 via-amber-300 via-40% to-amber-700',
  troops: 'bg-linear-to-b from-violet-300 via-violet-300 via-40% to-violet-700',
};

const StorageResource = ({
  resource,
  incoming,
  fullAt,
  emptyAt,
}: VillageStorageResourceDto) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const {
    calculatedResourceAmount: stored,
    hourlyProduction,
    storageCapacity: capacity,
    isFull,
    hasNegativeProduction,
  } = useCalculatedResource(resource);

  const colors = {
    ...segmentColors,
    stored:
      resource === 'wheat' && hasNegativeProduction
        ? 'bg-resource-bar-red'
        : segmentColors.stored,
  };

  const segments = [
    { source: 'stored', label: t('Stored'), amount: stored },
    {
      source: 'gathering',
      label: t('Gathering expeditions'),
      amount: incoming.gathering,
    },
    {
      source: 'marketplace',
      label: t('Marketplace'),
      amount: incoming.marketplace,
    },
    { source: 'troops', label: t('Troop movements'), amount: incoming.troops },
  ] as const;

  const totalIncoming =
    incoming.gathering + incoming.marketplace + incoming.troops;

  const percentage = (amount: number) => {
    return capacity > 0 ? (amount / capacity) * 100 : 0;
  };

  const total = stored + totalIncoming;
  const boundary = hasNegativeProduction ? emptyAt : fullAt;

  let remainingWidth = 100;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-medium">
          <Icon
            type={resource}
            className="size-5"
          />
          <span>
            {t(`RESOURCES.${resource.toUpperCase()}`)} {formatNumber(stored)} /{' '}
            {formatNumber(capacity)}
          </span>
        </span>
        <span className="text-sm tabular-nums">
          <span>
            {t('{{percent}}% filled', {
              percent: percentage(stored).toFixed(1),
            })}
          </span>
          {totalIncoming > 0 && (
            <span>
              {` · ${t('+{{percent}}% incoming', {
                percent: percentage(totalIncoming).toFixed(1),
              })}`}
            </span>
          )}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={t('Stored and incoming resources')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, percentage(total))}
        aria-valuetext={segments
          .map(({ label, amount }) => `${label}: ${formatNumber(amount)}`)
          .join(', ')}
        className="flex box-content h-2.5 overflow-hidden rounded-xs border border-[#b8b2a9] bg-muted shadow-inner"
      >
        {segments.map(({ source, label, amount }) => {
          const width = Math.min(
            remainingWidth,
            Math.max(0, percentage(amount)),
          );

          remainingWidth -= width;

          return (
            <div
              key={source}
              title={`${label}: ${formatNumber(amount)}`}
              className={colors[source]}
              style={{ width: `${width}%` }}
            />
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
        {segments
          .filter(({ source, amount }) => source === 'stored' || amount > 0)
          .map(({ source, label, amount }) => (
            <span
              key={source}
              className="flex items-center gap-1.5"
            >
              <span className={clsx('size-2.5 rounded-full', colors[source])} />
              {label}: {formatNumber(amount)}
            </span>
          ))}
      </div>
      {total > capacity && totalIncoming > 0 && (
        <Text className="text-sm text-amber-600 dark:text-amber-400">
          {t('{{amount}} resources exceed current free capacity', {
            amount: formatNumber(total - capacity),
          })}
        </Text>
      )}
      <div className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
        <span>
          {t('{{amount}} / hour', { amount: formatNumber(hourlyProduction) })}
        </span>
        <span>
          {hasNegativeProduction && stored <= 0 ? (
            t('Empty')
          ) : !hasNegativeProduction && isFull ? (
            t('Full')
          ) : boundary === null ? (
            t('Storage will not fill at current production')
          ) : (
            <span>
              {hasNegativeProduction ? t('Empty in') : t('Full in')}{' '}
              <Countdown endsAt={boundary} />
            </span>
          )}
        </span>
      </div>
    </div>
  );
};

export const Storage = () => {
  const { t } = useTranslation();
  const { buildingField } = use(BuildingFieldContext);
  const { storage } = useVillageStorage();

  const isGranary = granaryBuildingIds.has(buildingField!.buildingId);

  const resources = storage.resources.filter(({ resource }) => {
    return isGranary ? resource === 'wheat' : resource !== 'wheat';
  });

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Storage')}</Text>}>
          <Bookmark tab="storage" />
          <InformationPopover ariaLabel={t('Storage')}>
            <Text>
              {t(
                'Village storage and resources currently on the way. Timers include incoming deliveries and assume current production remains unchanged.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      {resources.map((resource) => (
        <StorageResource
          key={resource.resource}
          {...resource}
        />
      ))}
    </Section>
  );
};
