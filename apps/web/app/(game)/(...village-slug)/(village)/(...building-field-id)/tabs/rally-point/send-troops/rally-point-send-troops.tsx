import { useTranslation } from 'react-i18next';
import { Bookmark } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/bookmark';
// import { AttackRaidForm } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/rally-point/send-troops/components/attack-raid-form';
import { FoundNewVillageForm } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/rally-point/send-troops/components/found-new-village-form';
import { OasisOccupationForm } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/rally-point/send-troops/components/oasis-occupation-form';
import { ReinforcementRelocationForm } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/rally-point/send-troops/components/reinforcement-relocation-form';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { useTabParam } from 'app/(game)/(...village-slug)/hooks/routes/use-tab-param';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';

const tabs = [
  // 'attack-or-raid',
  'reinforce-or-relocate',
  'occupy-oasis',
  'found-new-village',
];

export const RallyPointSendTroops = () => {
  const { t } = useTranslation();
  const { tabIndex, navigateToTab } = useTabParam(
    tabs,
    'rally-point-send-troops-tab',
  );

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Send troops')}</Text>}>
          <Bookmark tab="send-troops" />
          <InformationPopover ariaLabel={t('Send troops')}>
            <Text>
              {t(
                'Send troops to attack, raid, reinforce, relocate, or found a new village. Choose the action tab that matches the mission before selecting the destination and units.',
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
          {/*<Tab value="attack-or-raid">{t('Attack or raid')}</Tab>*/}
          <Tab value="reinforce-or-relocate">{t('Reinforce or relocate')}</Tab>
          <Tab value="occupy-oasis">{t('Occupy oasis')}</Tab>
          <Tab value="found-new-village">{t('Found new village')}</Tab>
        </TabList>
        {/*<TabPanel value="attack-or-raid">*/}
        {/*  <AttackRaidForm />*/}
        {/*</TabPanel>*/}
        <TabPanel value="reinforce-or-relocate">
          <ReinforcementRelocationForm />
        </TabPanel>
        <TabPanel value="occupy-oasis">
          <OasisOccupationForm />
        </TabPanel>
        <TabPanel value="found-new-village">
          <FoundNewVillageForm />
        </TabPanel>
      </Tabs>
    </Section>
  );
};
