import { useTranslation } from 'react-i18next';
import { LuEllipsis } from 'react-icons/lu';
import { useLocation, useNavigate } from 'react-router';
import {
  isAdventureReport,
  isBattleReport,
  isGatheringExpeditionReport,
  isHuntingPartyReport,
  isMovementReport,
  isScheduledConstructionCancellationReport,
  isScoutingReport,
  isTradeReport,
  isUnitImprovementReport,
  isUnitResearchReport,
  isVillageFoundedReport,
} from '@pillage-first/utils/guards/report';
import type { Route } from '@react-router/types/app/(game)/(...village-slug)/(reports)/(...report-id)/+types/page';
import {
  AdventureHeroTable,
  AdventureReportTable,
} from 'app/(game)/(...village-slug)/(reports)/(...report-id)/components/adventure-report-table';
import { GatheringExpeditionReportTable } from 'app/(game)/(...village-slug)/(reports)/(...report-id)/components/gathering-expedition-report-table';
import { HuntingPartyReportTable } from 'app/(game)/(...village-slug)/(reports)/(...report-id)/components/hunting-party-report-table';
import { MovementReportTable } from 'app/(game)/(...village-slug)/(reports)/(...report-id)/components/movement-report-table';
import { ScheduledConstructionCancellationReportTable } from 'app/(game)/(...village-slug)/(reports)/(...report-id)/components/scheduled-construction-cancellation-report-table';
import { ScoutingReportTables } from 'app/(game)/(...village-slug)/(reports)/(...report-id)/components/scouting-report-tables';
import { TradeReportTable } from 'app/(game)/(...village-slug)/(reports)/(...report-id)/components/trade-report-table';
import { UnitImprovementReportTable } from 'app/(game)/(...village-slug)/(reports)/(...report-id)/components/unit-improvement-report-table';
import { UnitResearchReportTable } from 'app/(game)/(...village-slug)/(reports)/(...report-id)/components/unit-research-report-table';
import { VillageFoundedReportTable } from 'app/(game)/(...village-slug)/(reports)/(...report-id)/components/village-founded-report-table';
import { BattleReportTables } from 'app/(game)/(...village-slug)/components/report/battle-report-tables';
import {
  Report,
  ReportHeader,
} from 'app/(game)/(...village-slug)/components/report/report';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { ReportsListActions } from '../components/reports-list-actions';
import { useAdjacentReports } from '../hooks/use-adjacent-reports';
import { useFilteredReports } from '../hooks/use-filtered-reports';
import {
  ReportNavigationButtons,
  ReportsBackButton,
} from './components/report-navigation';
import { useReport } from './hooks/use-report';
import { useReportShortcuts } from './hooks/use-report-shortcuts';

const ReportPage = ({ params }: Route.ComponentProps) => {
  const { reportId: reportIdParam, villageSlug, serverSlug } = params;
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();

  const reportId = Number.parseInt(reportIdParam, 10);
  const { reports, updateReports, deleteReports } = useFilteredReports();
  const { report } = useReport(reportId);
  const {
    previousReportId,
    nextReportId,
    previousUnreadReportId,
    nextUnreadReportId,
  } = useAdjacentReports(reportId, reports);
  useReportShortcuts(nextReportId, previousReportId);

  const title = `${t('Report - {{reportId}}', { reportId })}  | Pillage First! - ${serverSlug} - ${villageSlug}`;

  if (!report) {
    return (
      <PageContents>
        <title>{title}</title>
        <div className="flex flex-col gap-2">
          <Text as="h1">{t('Report not found')}</Text>
          <Text>
            {t(
              'This report could not be found. It may have been deleted or is no longer available.',
            )}
          </Text>
        </div>
        <div className="flex justify-start">
          <ReportsBackButton />
        </div>
      </PageContents>
    );
  }

  return (
    <PageContents>
      <title>{title}</title>
      <Report report={report}>
        <ReportHeader
          actions={
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    aria-label={t('Actions')}
                    title={t('Actions')}
                    variant="outline"
                    size="sm"
                  >
                    <LuEllipsis />
                  </Button>
                }
              />
              <PopoverContent
                align="end"
                className="w-auto rounded-lg p-1 shadow-xl"
                side="bottom"
              >
                <ReportsListActions
                  reports={[report]}
                  updateReports={updateReports}
                  deleteReports={deleteReports}
                  onDelete={() =>
                    navigate({
                      pathname: '../reports',
                      search: location.search,
                    })
                  }
                  isPopoverActions
                />
              </PopoverContent>
            </Popover>
          }
        />
        {isBattleReport(report) && <BattleReportTables />}
        {isAdventureReport(report) && (
          <>
            <AdventureHeroTable />
            <AdventureReportTable />
          </>
        )}
        {isTradeReport(report) && <TradeReportTable />}
        {isScoutingReport(report) && <ScoutingReportTables />}
        {isMovementReport(report) && <MovementReportTable />}
        {isHuntingPartyReport(report) && <HuntingPartyReportTable />}
        {isGatheringExpeditionReport(report) && (
          <GatheringExpeditionReportTable />
        )}
        {isUnitResearchReport(report) && <UnitResearchReportTable />}
        {isUnitImprovementReport(report) && <UnitImprovementReportTable />}
        {isVillageFoundedReport(report) && <VillageFoundedReportTable />}
        {isScheduledConstructionCancellationReport(report) && (
          <ScheduledConstructionCancellationReportTable />
        )}
      </Report>
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1">
          <ReportsBackButton />
        </div>
        <ReportNavigationButtons
          previousReportId={previousReportId}
          nextReportId={nextReportId}
          previousUnreadReportId={previousUnreadReportId}
          nextUnreadReportId={nextUnreadReportId}
        />
      </div>
    </PageContents>
  );
};

export default ReportPage;
