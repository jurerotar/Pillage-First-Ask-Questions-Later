import {
  type QueryClient,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { use } from 'react';
import type { ReportListingDto } from '@pillage-first/types/dtos/report';
import type { BaseReport } from '@pillage-first/types/models/report';
import {
  reportListingsCacheKey,
  reportsCacheKey,
  unreadReportCountQueryKey,
} from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api/api-context';

export const markReportRead = (
  queryClient: QueryClient,
  reportId: BaseReport['id'],
) => {
  const listings = queryClient.getQueriesData<ReportListingDto[]>({
    queryKey: [reportListingsCacheKey],
    predicate: ({ queryKey }) => queryKey[1] !== unreadReportCountQueryKey,
  });

  let foundRead = false;
  let foundUnread = false;

  for (const [key, reports] of listings) {
    if (!reports) {
      continue;
    }

    const index = reports.findIndex(({ id }) => id === reportId);
    if (index === -1) {
      continue;
    }

    const report = reports[index];
    if (report.isRead) {
      foundRead ||= !queryClient.getQueryState(key)?.isInvalidated;
      continue;
    }

    foundUnread = true;
    queryClient.setQueryData(
      key,
      reports.with(index, { ...report, isRead: true }),
    );
  }

  // Missing or conflicting listings cannot confirm the report was already read.
  if (!foundRead || foundUnread) {
    void queryClient.invalidateQueries({
      queryKey: [reportListingsCacheKey, unreadReportCountQueryKey],
    });
  }
};

export const useReport = (reportId: BaseReport['id']) => {
  const { apiClient } = use(ApiContext);
  const queryClient = useQueryClient();

  const { data: report } = useSuspenseQuery({
    queryKey: [reportsCacheKey, reportId],
    queryFn: async () => {
      const { data } = await apiClient.get('/reports/:reportId', {
        path: {
          reportId,
        },
      });

      if (data) {
        markReportRead(queryClient, reportId);
      }

      return data;
    },
  });

  return {
    report,
  };
};
