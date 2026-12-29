import { useTranslation } from 'react-i18next';
import { Bookmark } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/bookmark';
import { CelebrationCard } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/town-hall/components/celebration-card';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { TownHallCelebrationTable } from 'app/(game)/(village-slug)/components/town-hall-celebration-table';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useTabParam } from 'app/(game)/(village-slug)/hooks/routes/use-tab-param';
import { useActiveCelebration } from 'app/(game)/(village-slug)/hooks/use-active-celebration';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';

const tabs = ['small-celebration', 'large-celebration'];

export const TownHallCelebrations = () => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const hasActiveCelebration = !!useActiveCelebration();
  const { tabIndex, navigateToTab } = useTabParam(
    tabs,
    'town-hall-celebrations-tab',
  );

  const townHallLevel = Math.max(
    ...currentVillage.buildingFields
      .filter(({ buildingId }) => buildingId === 'TOWN_HALL')
      .map(({ level }) => level),
    0,
  );

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Celebrations')}</Text>}>
          <Bookmark tab="celebrations" />
          <InformationPopover ariaLabel={t('Celebrations')}>
            <Text>
              {t(
                'The Town Hall allows you to hold celebrations, which instantly grant Culture Points. Upgrading the Town Hall reduces the cooldown time between celebrations, allowing you to generate Culture Points more frequently.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
        {hasActiveCelebration && <TownHallCelebrationTable />}
      </SectionContent>
      <SectionContent>
        <Tabs
          value={tabs[tabIndex] ?? tabs[0]}
          onValueChange={(value) => {
            navigateToTab(value);
          }}
        >
          <TabList>
            <Tab value="small-celebration">{t('Small Celebration')}</Tab>
            <Tab value="large-celebration">{t('Large Celebration')}</Tab>
          </TabList>
          <TabPanel value="small-celebration">
            <CelebrationCard
              hasActiveCelebration={hasActiveCelebration}
              celebrationType="small"
              townHallLevel={townHallLevel}
            />
          </TabPanel>
          <TabPanel value="large-celebration">
            <CelebrationCard
              hasActiveCelebration={hasActiveCelebration}
              celebrationType="large"
              townHallLevel={townHallLevel}
            />
          </TabPanel>
        </Tabs>
      </SectionContent>
    </Section>
  );
};
