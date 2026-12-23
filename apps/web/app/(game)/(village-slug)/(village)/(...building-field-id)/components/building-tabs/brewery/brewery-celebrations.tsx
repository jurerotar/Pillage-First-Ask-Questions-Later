import { useTranslation } from 'react-i18next';
import { Bookmark } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/bookmark';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { useTabParam } from 'app/(game)/(village-slug)/hooks/routes/use-tab-param';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';

const tabs = ['brew-of-war', 'brew-of-siege', 'brew-of-conquer'];

export const BreweryCelebration = () => {
  const { t } = useTranslation();
  const { tabIndex, navigateToTab } = useTabParam(
    tabs,
    'brewery-celebration-tab',
  );

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Celebration')}</Text>}>
          <Bookmark tab="celebration" />
          <InformationPopover ariaLabel={t('Celebration')}>
            <Text>
              {t(
                'Tasty mead is brewed in the brewery and later quaffed by the soldiers during their celebrations. These drinks make your soldiers braver and stronger when attacking others. Different brews served cause different effects on your troops.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent>
        <Tabs
          value={tabs[tabIndex] ?? tabs[0]}
          onValueChange={(value) => {
            navigateToTab(value);
          }}
        >
          <TabList>
            <Tab value="brew-of-war">{t('Brew of war')}</Tab>
            <Tab value="brew-of-siege">{t('Brew of siege')}</Tab>
            <Tab value="brew-of-conquer">{t('Brew of conquer')}</Tab>
          </TabList>
          <TabPanel value="brew-of-war">
            <SectionContent>
              <SectionHeader title={<Text as="h2">{t('Brew of war')}</Text>}>
                <InformationPopover ariaLabel={t('Brew of war')}>
                  <Text>
                    {t(
                      'A potent blend brewed for berserk fury. Your warriors march with unmatched aggression, gaining +20% attack power. But in their drunken rage, catapult no longer aim accurately and chiefs lose 50% of their persuasive edge',
                    )}
                  </Text>
                </InformationPopover>
              </SectionHeader>
              <Text className="font-medium">{t('Effects')}:</Text>
              <ul className="list-disc pl-4">
                <li>
                  <Text>{t('20% attack bonus')}</Text>
                </li>
                <li>
                  <Text>{t('Catapult may only target random buildings')}</Text>
                </li>
                <li>
                  <Text>{t('Chiefs effectiveness reduced by 50%')}</Text>
                </li>
              </ul>
            </SectionContent>
          </TabPanel>
          <TabPanel value="brew-of-siege">
            <SectionContent>
              <SectionHeader title={<Text as="h2">{t('Brew of siege')}</Text>}>
                <InformationPopover ariaLabel={t('Brew of siege')}>
                  <Text>
                    {t(
                      'A strong ale that stirs courage without clouding aim. Your armies gain a solid +10% attack, while siege weapons remain steady. Chiefs, however, still stumble over their words, reducing their effectiveness by 50%.',
                    )}
                  </Text>
                </InformationPopover>
              </SectionHeader>
              <Text className="font-medium">{t('Effects')}:</Text>
              <ul className="list-disc pl-4">
                <li>
                  <Text>{t('10% attack bonus')}</Text>
                </li>
                <li>
                  <Text>
                    {t('Catapult retain ability to target specific buildings')}
                  </Text>
                </li>
                <li>
                  <Text>{t('Chiefs effectiveness reduced by 50%')}</Text>
                </li>
              </ul>
            </SectionContent>
          </TabPanel>
          <TabPanel value="brew-of-conquer">
            <SectionContent>
              <SectionHeader
                title={<Text as="h2">{t('Brew of conquer')}</Text>}
              >
                <InformationPopover ariaLabel={t('Brew of conquer')}>
                  <Text>
                    {t(
                      'A refined brew favored by chieftains. Grants a modest +5% attack boost, sharpens tongues for loyalty speeches, but leaves catapult operators too cheerful to aim straight.',
                    )}
                  </Text>
                </InformationPopover>
              </SectionHeader>
              <Text className="font-medium">{t('Effects')}:</Text>
              <ul className="list-disc pl-4">
                <li>
                  <Text>{t('5% attack bonus')}</Text>
                </li>
                <li>
                  <Text>{t('Catapult may only target random buildings')}</Text>
                </li>
                <li>
                  <Text>{t('Chiefs retain full effectiveness')}</Text>
                </li>
              </ul>
            </SectionContent>
          </TabPanel>
        </Tabs>
        <Alert variant="warning">
          {t('This page is still under development')}
        </Alert>
      </SectionContent>
    </Section>
  );
};
