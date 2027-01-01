import { useTranslation } from 'react-i18next';
import type { Route } from '@react-router/types/app/(game)/(...village-slug)/(reports)/+types/page';
import { ReportFilters } from 'app/(game)/(...village-slug)/(reports)/components/report-filters';
import { ReportsList } from 'app/(game)/(...village-slug)/(reports)/components/reports-list';
import { ReportsListHeader } from 'app/(game)/(...village-slug)/(reports)/components/reports-list-header';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';
import { useFilteredReports } from './hooks/use-filtered-reports';

const ReportsPage = ({ params }: Route.ComponentProps) => {
  const { serverSlug, villageSlug } = params;

  const { t } = useTranslation();
  const {
    scope,
    reports,
    updateReports,
    deleteReports,
    reportFilters,
    onReportFiltersChange,
    page,
    handlePageChange,
    navigateToTab,
  } = useFilteredReports();

  const unreadReportIds = reports
    .filter(({ isRead }) => !isRead)
    .map(({ id }) => id);

  const title = `${t('Reports')} | Pillage First! - ${serverSlug} - ${villageSlug}`;

  return (
    <PageContents>
      <title>{title}</title>
      <Section>
        <SectionContent>
          <SectionHeader title={<Text as="h1">{t('Reports')}</Text>}>
            <InformationPopover ariaLabel={t('Reports')}>
              <Text>
                {t(
                  'Review categorized in-game reports across all villages, archived reports and the current village.',
                )}
              </Text>
            </InformationPopover>
          </SectionHeader>
          <ReportFilters
            reportFilters={reportFilters}
            onChange={onReportFiltersChange}
          />
        </SectionContent>
        <SectionContent>
          <Tabs
            value={scope}
            onValueChange={navigateToTab}
          >
            <TabList>
              <Tab value="global">{t('All')}</Tab>
              <Tab value="unread">{t('Unread')}</Tab>
              <Tab value="archived">{t('Archived')}</Tab>
              <Tab value="village">{t('This village')}</Tab>
            </TabList>
            <TabPanel value={scope}>
              <Section>
                <SectionContent>
                  <ReportsListHeader scope={scope} />
                </SectionContent>
                <SectionContent>
                  <ReportsList
                    reports={reports}
                    page={page}
                    updateReports={updateReports}
                    deleteReports={deleteReports}
                    handlePageChange={handlePageChange}
                    footerActions={
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={unreadReportIds.length === 0}
                        onClick={() =>
                          updateReports({
                            reportIds: unreadReportIds,
                            tags: { read: true },
                          })
                        }
                      >
                        {t('Mark all as read')}
                      </Button>
                    }
                  />
                </SectionContent>
              </Section>
            </TabPanel>
          </Tabs>
        </SectionContent>
      </Section>
    </PageContents>
  );
};

export default ReportsPage;
