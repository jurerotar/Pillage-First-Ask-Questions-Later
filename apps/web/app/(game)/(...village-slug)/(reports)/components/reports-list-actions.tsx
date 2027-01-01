import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import type { ReportListingDto } from '@pillage-first/types/dtos/report';
import type { ReportTag } from '@pillage-first/types/models/report';
import type { useReports } from 'app/(game)/(...village-slug)/hooks/reports/use-reports';
import { Button } from 'app/components/ui/button';
import { ConfirmationDialog } from 'app/components/ui/confirmation-dialog';
import { useDialog } from 'app/hooks/use-dialog';

type ReportsListActionsProps = {
  reports: Pick<ReportListingDto, 'id' | 'isRead' | 'isArchived'>[];
  updateReports: ReturnType<typeof useReports>['updateReports'];
  deleteReports: ReturnType<typeof useReports>['deleteReports'];
  onAction?: () => void;
  onDelete?: () => void;
  isPopoverActions?: boolean;
};

export const ReportsListActions = ({
  reports,
  updateReports,
  deleteReports,
  onAction,
  onDelete,
  isPopoverActions = false,
}: ReportsListActionsProps) => {
  const { t } = useTranslation();
  const {
    data: pendingIds,
    openModal: requestDeletion,
    closeModal: cancelDeletion,
  } = useDialog<number[]>();
  const reportIds = reports.map(({ id }) => id);
  const canMarkAsRead = reports.some(({ isRead }) => !isRead);
  const canMarkAsUnread = reports.some(({ isRead }) => isRead);
  const canArchive = reports.some(({ isArchived }) => !isArchived);
  const canUnarchive = reports.some(({ isArchived }) => isArchived);
  const actionVariant = isPopoverActions ? 'ghost' : 'outline';

  const updateSelectedReports = (tags: Partial<Record<ReportTag, boolean>>) => {
    updateReports({ reportIds, tags });
    onAction?.();
  };

  const deleteSelectedReports = (ids: number[]) => {
    deleteReports({ reportIds: ids });
    onDelete?.();
    onAction?.();
  };

  return (
    <div
      className={clsx(
        'flex',
        isPopoverActions ? 'flex-col' : 'flex-row flex-wrap gap-2',
      )}
    >
      <Button
        aria-label={t('Delete')}
        title={t('Delete')}
        variant={actionVariant}
        disabled={reportIds.length === 0}
        onClick={() => {
          if (reportIds.length > 1 || canUnarchive) {
            requestDeletion(reportIds);
          } else {
            deleteSelectedReports(reportIds);
          }
        }}
        size={isPopoverActions ? 'default' : 'sm'}
      >
        {t('Delete')}
      </Button>
      {pendingIds && (
        <ConfirmationDialog
          open
          title={
            pendingIds.length === 1
              ? t('Delete archived report?')
              : t('Delete {{count}} reports?', { count: pendingIds.length })
          }
          description={t('This action cannot be undone.')}
          confirmLabel={t('Delete')}
          onClose={cancelDeletion}
          onConfirm={() => deleteSelectedReports(pendingIds)}
        />
      )}
      {canMarkAsRead && (
        <Button
          aria-label={t('Read')}
          title={t('Read')}
          variant={actionVariant}
          onClick={() => updateSelectedReports({ read: true })}
          size={isPopoverActions ? 'default' : 'sm'}
        >
          {t('Read')}
        </Button>
      )}
      {canMarkAsUnread && (
        <Button
          aria-label={t('Unread')}
          title={t('Unread')}
          variant={actionVariant}
          onClick={() => updateSelectedReports({ read: false })}
          size={isPopoverActions ? 'default' : 'sm'}
        >
          {t('Unread')}
        </Button>
      )}
      {canArchive && (
        <Button
          aria-label={t('Archive')}
          title={t('Archive')}
          variant={actionVariant}
          onClick={() => updateSelectedReports({ archived: true })}
          size={isPopoverActions ? 'default' : 'sm'}
        >
          {t('Archive')}
        </Button>
      )}
      {canUnarchive && (
        <Button
          aria-label={t('Unarchive')}
          title={t('Unarchive')}
          variant={actionVariant}
          onClick={() => updateSelectedReports({ archived: false })}
          size={isPopoverActions ? 'default' : 'sm'}
        >
          {t('Unarchive')}
        </Button>
      )}
    </div>
  );
};
