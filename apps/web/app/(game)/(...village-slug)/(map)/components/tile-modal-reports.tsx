import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useTileReports } from 'app/(game)/(...village-slug)/hooks/reports/use-tile-reports';
import { getReportSubject } from 'app/(game)/(...village-slug)/utils/report-subject';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { CookieContext } from 'app/providers/cookie-context';
import type { TileModalProps } from './tile-modal-props';

export const TileModalReports = ({ tile }: TileModalProps) => {
  const { t } = useTranslation();
  const { locale } = use(CookieContext);
  const { reports: tileReports } = useTileReports(tile.id);

  if (tileReports.length === 0) {
    return <Text>{t('No reports found yet.')}</Text>;
  }

  return (
    <ul className="flex flex-col divide-y divide-border">
      {tileReports.map((report) => (
        <li key={report.id}>
          <Link
            className="flex gap-2 py-2 text-sm hover:bg-accent"
            to={`../reports/${report.id}`}
          >
            <Icon
              className="size-4 shrink-0"
              type={report.outcome}
            />
            <span className="flex min-w-0 flex-col gap-1">
              <Text variant="link">{getReportSubject(report, t)}</Text>
              <time
                className="text-xs text-muted-foreground"
                dateTime={new Date(report.timestamp).toISOString()}
              >
                {new Date(report.timestamp).toLocaleString(locale, {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })}
              </time>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
};
