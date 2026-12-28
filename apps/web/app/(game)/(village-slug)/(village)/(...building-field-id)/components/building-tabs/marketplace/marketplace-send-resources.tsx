import { useTranslation } from 'react-i18next';
import { Bookmark } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/bookmark';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { SendResourcesForm } from './components/send-resources-form';

export const MarketplaceSendResources = () => {
  const { t } = useTranslation();

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Send resources')}</Text>}>
          <Bookmark tab="send-resources" />
          <InformationPopover ariaLabel={t('Send resources')}>
            <Text>{t('Transfer resources between your villages.')}</Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent>
        <SendResourcesForm />
      </SectionContent>
    </Section>
  );
};
