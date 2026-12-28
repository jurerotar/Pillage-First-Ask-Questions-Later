import { useTranslation } from 'react-i18next';
import { calculateCulturePointsRequirementForVillageCount } from '@pillage-first/game-assets/utils/culture-points';
import { Bookmark } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/bookmark';
import {
  OverflowContainer,
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { CulturePoints } from 'app/(game)/(village-slug)/components/culture-points';
import { useTabParam } from 'app/(game)/(village-slug)/hooks/routes/use-tab-param';
import { useCulturePoints } from 'app/(game)/(village-slug)/hooks/use-culture-points';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';
import { useIntl } from 'app/hooks/use-intl';

const tabs = ['culture-points', 'culture-point-requirements'];
const minimumRequirementRows = 20;

const CulturePointRequirements = () => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { server } = useServer();
  const { culturePoints } = useCulturePoints();
  const { culturePointsRequirementSpeed } = server.configuration;
  const nextVillageCount = culturePoints.villageCount + 1;
  const villageCounts = Array.from(
    { length: Math.max(minimumRequirementRows, nextVillageCount) },
    (_, index) => index + 1,
  );

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell scope="col">{t('Villages')}</TableHeaderCell>
            <TableHeaderCell scope="col">
              {t('Culture points required')}
            </TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {villageCounts.map((villageCount) => {
            const isNextVillage = villageCount === nextVillageCount;

            return (
              <TableRow
                key={villageCount}
                className={
                  isNextVillage
                    ? 'bg-muted font-semibold hover:bg-muted'
                    : undefined
                }
              >
                <TableCell>
                  {isNextVillage && (
                    <span className="sr-only">{t('Next village')} </span>
                  )}
                  <span>{formatNumber(villageCount)}</span>
                </TableCell>
                <TableCell>
                  {formatNumber(
                    calculateCulturePointsRequirementForVillageCount(
                      villageCount,
                      culturePointsRequirementSpeed,
                    ),
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </OverflowContainer>
  );
};

export const ResidenceExpansion = () => {
  const { t } = useTranslation();
  const { tabIndex, navigateToTab } = useTabParam(tabs, 'expansion-tab');

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Expansion')}</Text>}>
          <Bookmark tab="expansion" />
          <InformationPopover ariaLabel={t('Expansion')}>
            <Text>
              {t(
                'Track your culture point production and see how many points you need to unlock more villages.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent>
        <Tabs
          value={tabs[tabIndex] ?? tabs[0]}
          onValueChange={navigateToTab}
        >
          <TabList aria-label={t('Expansion')}>
            <Tab value="culture-points">{t('Culture points')}</Tab>
            <Tab value="culture-point-requirements">
              {t('Culture point requirements')}
            </Tab>
          </TabList>
          <TabPanel value="culture-points">
            <CulturePoints />
          </TabPanel>
          <TabPanel value="culture-point-requirements">
            <CulturePointRequirements />
          </TabPanel>
        </Tabs>
      </SectionContent>
    </Section>
  );
};
