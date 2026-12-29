import {
  createContext,
  type PropsWithChildren,
  type ReactNode,
  use,
  useMemo,
} from 'react';
import { useTranslation } from 'react-i18next';
import type { CombatDto } from '@pillage-first/types/dtos/combat';
import type { ReportDto as ReportType } from '@pillage-first/types/dtos/report';
import { getReportSubject } from 'app/(game)/(...village-slug)/utils/report-subject';
import { Text } from 'app/components/text';

export type BattleReport = Extract<ReportType, { type: 'battle' }>;

type ReportContextState = {
  report: ReportType | CombatDto;
};

export const ReportContext = createContext<ReportContextState>(
  {} as ReportContextState,
);

type ReportProps = {
  report: ReportType | CombatDto;
};

export const Report = ({
  report,
  children,
}: PropsWithChildren<ReportProps>) => {
  const value = useMemo(
    () => ({
      report,
    }),
    [report],
  );

  return (
    <ReportContext value={value}>
      <article className="flex flex-col gap-2">{children}</article>
    </ReportContext>
  );
};

type ReportHeaderProps = {
  actions?: ReactNode;
};

export const ReportHeader = ({ actions }: ReportHeaderProps) => {
  const { t } = useTranslation();
  const { report } = use(ReportContext);

  if ('combatMode' in report) {
    return <Text as="h2">{t('Combat report')}</Text>;
  }

  return (
    <div className="flex flex-col gap-2">
      <Text as="h1">{getReportSubject(report, t)}</Text>
      <div className="flex items-center justify-between gap-2">
        <Text
          as="span"
          className="text-foreground-muted"
        >
          {new Date(report.timestamp).toLocaleString()}
        </Text>
        {actions}
      </div>
    </div>
  );
};
