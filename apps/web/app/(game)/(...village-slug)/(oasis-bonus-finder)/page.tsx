import { useTranslation } from 'react-i18next';
import type { Route } from '@react-router/types/app/(game)/(...village-slug)/(oasis-bonus-finder)/+types/page';
import { OasisBonusFilters } from 'app/(game)/(...village-slug)/(oasis-bonus-finder)/components/oasis-bonus-filters';
import { OasisBonusResults } from 'app/(game)/(...village-slug)/(oasis-bonus-finder)/components/oasis-bonus-results';
import { useOasisBonusFinder } from 'app/(game)/(...village-slug)/(oasis-bonus-finder)/hooks/use-oasis-bonus-finder';
import { Section } from 'app/(game)/(...village-slug)/components/building-layout';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';

const OasisBonusFinderPage = ({ params }: Route.ComponentProps) => {
  const { serverSlug, villageSlug } = params;

  const { t } = useTranslation();
  const { form, halfSize, onSubmit, isFetching, data, isFetched } =
    useOasisBonusFinder();

  const title = `${t('Oasis bonus finder')} | Pillage First! - ${serverSlug} - ${villageSlug}`;

  return (
    <PageContents>
      <title>{title}</title>
      <SectionHeader title={<Text as="h1">{t('Oasis bonus finder')}</Text>}>
        <InformationPopover ariaLabel={t('Oasis bonus finder')}>
          <Text>
            {t(
              'Search for villages that offer your desired resources and oasis bonuses.',
            )}
          </Text>
        </InformationPopover>
      </SectionHeader>
      <Section>
        <OasisBonusFilters
          form={form}
          halfSize={halfSize}
          onSubmit={onSubmit}
          isFetching={isFetching}
        />
        <OasisBonusResults
          data={data}
          isFetched={isFetched}
        />
      </Section>
    </PageContents>
  );
};

export default OasisBonusFinderPage;
