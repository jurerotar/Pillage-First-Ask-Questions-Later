import type { ComponentProps, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReportListingDto } from '@pillage-first/types/dtos/report';
import { Section } from 'app/(game)/(village-slug)/components/building-layout';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import type { useReports } from 'app/(game)/(village-slug)/hooks/use-reports';
import { Pagination } from 'app/components/ui/pagination';
import { useReportSelection } from '../hooks/use-report-selection';
import { ReportsTable } from './reports-table';

const REPORTS_PER_PAGE = 20;

type ReportsToolbarProps = ComponentProps<typeof Pagination> & {
  actions?: ReactNode;
};

const ReportsToolbar = ({
  actions,
  ...paginationProps
}: ReportsToolbarProps) => {
  return (
    <div className="flex w-full items-center justify-between gap-2">
      <div>{actions}</div>
      <Pagination {...paginationProps} />
    </div>
  );
};

type ReportsListProps = {
  reports: ReportListingDto[];
  page: number;
  toolbarActions?: ReactNode;
  updateReports: ReturnType<typeof useReports>['updateReports'];
  deleteReports: ReturnType<typeof useReports>['deleteReports'];
  handlePageChange: (newPage: number | ((prev: number) => number)) => void;
};

export const ReportsList = ({
  reports,
  page,
  toolbarActions,
  updateReports,
  deleteReports,
  handlePageChange,
}: ReportsListProps) => {
  const { t } = useTranslation();
  const pagination = usePagination(reports, REPORTS_PER_PAGE, page);
  const {
    selectedReportIds,
    allVisibleReportsSelected,
    toggleSelectedReport,
    toggleVisibleReports,
    clearSelectedReports,
  } = useReportSelection(pagination.currentPageItems);

  return (
    <Section>
      <ReportsToolbar
        {...pagination}
        actions={toolbarActions}
        aria-label={t('Top pagination')}
        setPage={handlePageChange}
      />
      <ReportsTable
        reports={pagination.currentPageItems}
        hasReports={reports.length > 0}
        selectedReportIds={selectedReportIds}
        allVisibleReportsSelected={allVisibleReportsSelected}
        onToggleReport={toggleSelectedReport}
        onToggleVisibleReports={toggleVisibleReports}
        updateReports={updateReports}
        deleteReports={deleteReports}
        clearSelectedReports={clearSelectedReports}
      />
      <ReportsToolbar
        {...pagination}
        actions={toolbarActions}
        aria-label={t('Bottom pagination')}
        setPage={handlePageChange}
      />
    </Section>
  );
};
