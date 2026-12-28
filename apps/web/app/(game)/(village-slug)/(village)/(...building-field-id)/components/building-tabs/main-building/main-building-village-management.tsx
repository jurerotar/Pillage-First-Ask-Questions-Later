import { useTranslation } from 'react-i18next';
import { Bookmark } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/bookmark';
import { AbandonVillage } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/main-building/components/abandon-village';
import { DemolishBuilding } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/main-building/components/demolish-building';
import { RearrangeBuildingFields } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/main-building/components/rearrange-building-fields';
import { RenameVillage } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/main-building/components/rename-village';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { useTabParam } from 'app/(game)/(village-slug)/hooks/routes/use-tab-param';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';

const tabs = [
  'rename-village',
  'demolish-buildings',
  'rearrange-building-fields',
  'abandon-village',
];

export const MainBuildingVillageManagement = () => {
  const { t } = useTranslation();
  const { tabIndex, navigateToTab } = useTabParam(
    tabs,
    'main-building-village-management-tab',
  );

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Village management')}</Text>}>
          <Bookmark tab="village-management" />
          <InformationPopover ariaLabel={t('Village management')}>
            <Text>
              {t(
                'The main building is the administrative center of your village. From here, you can rename your village and manage its infrastructure. If needed, you can also demolish existing buildings to make room for new development or restructure your layout.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <Tabs
        value={tabs[tabIndex] ?? tabs[0]}
        onValueChange={(value) => {
          navigateToTab(value);
        }}
      >
        <TabList>
          <Tab value="rename-village">{t('Rename village')}</Tab>
          <Tab value="demolish-buildings">{t('Demolish buildings')}</Tab>
          <Tab value="rearrange-building-fields">
            {t('Rearrange buildings')}
          </Tab>
          <Tab value="abandon-village">{t('Abandon village')}</Tab>
        </TabList>
        <TabPanel value="rename-village">
          <RenameVillage />
        </TabPanel>
        <TabPanel value="demolish-buildings">
          <DemolishBuilding />
        </TabPanel>
        <TabPanel value="rearrange-building-fields">
          <RearrangeBuildingFields />
        </TabPanel>
        <TabPanel value="abandon-village">
          <AbandonVillage />
        </TabPanel>
      </Tabs>
    </Section>
  );
};
