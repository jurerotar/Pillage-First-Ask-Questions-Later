import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import type { ReportScope } from '@pillage-first/types/dtos/report';
import type { BaseReport, ReportTag } from '@pillage-first/types/models/report';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import {
  reportListingsCacheKey,
  reportsCacheKey,
  unreadReportCountQueryKey,
} from 'app/(game)/constants/query-keys';
import { useGameToast } from 'app/(game)/hooks/use-game-toast';
import { ApiContext } from 'app/(game)/providers/api/api-context';
import { invalidateQueries } from 'app/utils/react-query';

export const useReports = (scope: ReportScope = 'global') => {
  const { apiClient } = use(ApiContext);
  const { currentVillage } = useCurrentVillage();
  const { t } = useTranslation();
  const gameToast = useGameToast();
  const { reportId } = useParams();
  const isViewingUnreadReport = scope === 'unread' && !!reportId;

  const { data: reports } = useSuspenseQuery({
    queryKey: [reportListingsCacheKey, currentVillage.id, scope],
    // Keep the unread navigation order stable across background invalidations.
    staleTime: isViewingUnreadReport ? 'static' : 0,
    refetchOnMount: scope === 'unread' ? 'always' : true,
    queryFn: async () => {
      const { data } = await apiClient.get('/reports', {
        query: {
          scope,
          ...(scope === 'village' ? { villageId: currentVillage.id } : {}),
        },
      });
      return data;
    },
  });

  const { mutate: updateReports } = useMutation<
    void,
    Error,
    {
      reportIds: BaseReport['id'][];
      tags: Partial<Record<ReportTag, boolean>>;
    }
  >({
    mutationFn: async (body) => {
      await apiClient.patch('/reports', { body });
    },
    onSuccess: async (_data, { reportIds }, _onMutateResult, context) => {
      await invalidateQueries(context, [
        [reportListingsCacheKey],
        ...reportIds.map((reportId) => [reportsCacheKey, reportId]),
      ]);
    },
  });

  const { mutate: deleteReports } = useMutation<
    void,
    Error,
    { reportIds: BaseReport['id'][] }
  >({
    mutationFn: async ({ reportIds }) => {
      await apiClient.delete('/reports', {
        body: reportIds,
      });
    },
    onSuccess: async (_data, { reportIds }, _onMutateResult, context) => {
      const deletedReportIds = new Set(reportIds);

      context.client.setQueriesData<typeof reports>(
        {
          queryKey: [reportListingsCacheKey],
          predicate: ({ queryKey }) =>
            queryKey[1] !== unreadReportCountQueryKey,
        },
        (reports = []) => {
          return reports.filter((report) => !deletedReportIds.has(report.id));
        },
      );

      for (const reportId of reportIds) {
        context.client.removeQueries({
          queryKey: [reportsCacheKey, reportId],
          exact: true,
        });
      }

      await invalidateQueries(context, [[reportListingsCacheKey]]);

      gameToast(
        'reports-deleted',
        reportIds.length === 1
          ? t('Report deleted')
          : t('{{count}} reports deleted', { count: reportIds.length }),
        { variant: 'success' },
      );
    },
  });

  return {
    reports,
    updateReports,
    deleteReports,
  };
};
