import { useTranslation } from 'react-i18next';
import { Bookmark } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/bookmark';
import { CageConstructionForm } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/cage-construction-form';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { CageProductionTable } from 'app/(game)/(...village-slug)/components/cage-production-table';
import { useCageProductionQueue } from 'app/(game)/(...village-slug)/hooks/use-cage-production-queue';
import { useComputedEffect } from 'app/(game)/(...village-slug)/hooks/use-computed-effect';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Progress } from 'app/components/ui/progress';
import { useIntl } from 'app/hooks/use-intl';
import { useTrapperCageStats } from './hooks/use-trapper-cage-stats';

export const TrapperCages = () => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { total: trapperCapacity } = useComputedEffect('trapperCapacity');
  const { trapperCageStats } = useTrapperCageStats();
  const { batches, queuedAmount: queuedCageAmount } = useCageProductionQueue(
    'trapperCageProduction',
  );
  const remainingCapacity = Math.max(
    0,
    trapperCapacity - trapperCageStats.total - queuedCageAmount,
  );

  const usedCapacity = trapperCageStats.total + queuedCageAmount;
  const capacityProgress =
    trapperCapacity > 0 ? (usedCapacity / trapperCapacity) * 100 : 0;

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Trapper cages')}</Text>}>
          <Bookmark tab="cages" />
          <InformationPopover ariaLabel={t('Trapper cages')}>
            <Text>
              {t(
                'Trapper cages are village traps. Free cages can capture incoming enemy troops; occupied cages keep one captured unit each until it is released or freed.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent>
        <Text as="h2">{t('Current cages')}</Text>
        <div className="flex flex-col gap-2">
          <div className="flex gap-2 items-center justify-between flex-wrap">
            <Text>
              {t('{{used}} of {{capacity}} cage slots used', {
                used: formatNumber(usedCapacity),
                capacity: formatNumber(trapperCapacity),
              })}
            </Text>
            <Text>
              {t('{{free}} free, {{occupied}} occupied, {{queued}} queued', {
                free: formatNumber(trapperCageStats.free),
                occupied: formatNumber(trapperCageStats.occupied),
                queued: formatNumber(queuedCageAmount),
              })}
            </Text>
          </div>
          <Progress value={capacityProgress} />
        </div>
      </SectionContent>
      <SectionContent>
        <CageProductionTable
          type="trapperCageProduction"
          batches={batches}
        />
      </SectionContent>
      <SectionContent>
        <div className="p-2 border border-border">
          <article className="flex flex-col gap-2 relative">
            <section>
              <SectionHeader
                title={
                  <div className="flex gap-2 items-center font-semibold">
                    <Icon
                      className="size-6 shrink-0"
                      type="trapperCapacity"
                    />
                    <Text as="h2">{t('Trapper cage')}</Text>
                  </div>
                }
              >
                <InformationPopover ariaLabel={t('Trapper cage')}>
                  <Text>
                    {t(
                      'A hidden trap slot that can hold one captured enemy unit after a failed raid or attack.',
                    )}
                  </Text>
                </InformationPopover>
              </SectionHeader>
            </section>
            <CageConstructionForm
              type="trapperCageProduction"
              remainingCapacity={remainingCapacity}
            />
          </article>
        </div>
      </SectionContent>
    </Section>
  );
};
