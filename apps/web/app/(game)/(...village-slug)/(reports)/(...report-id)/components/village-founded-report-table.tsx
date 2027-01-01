import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { ReportDto as ReportType } from '@pillage-first/types/dtos/report';
import { OverflowContainer } from 'app/(game)/(...village-slug)/components/building-layout';
import { ReportContext } from 'app/(game)/(...village-slug)/components/report/report';
import { Text } from 'app/components/text';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';

type VillageFoundedReport = Extract<ReportType, { type: 'villageFounded' }>;

export const VillageFoundedReportTable = () => {
  const { t } = useTranslation();
  const { report: _report } = use(ReportContext);
  const report = _report as VillageFoundedReport;

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell
              colSpan={2}
              className="text-left"
            >
              <Text>{t('Village founded')}</Text>
            </TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell className="text-left font-medium">
              {t('Origin')}
            </TableCell>
            <TableCell className="text-left">
              <Link
                to={`../map?x=${report.summary.originCoordinates.x}&y=${report.summary.originCoordinates.y}`}
                className="text-link"
              >
                {report.summary.originName} (
                {report.summary.originCoordinates.x}|
                {report.summary.originCoordinates.y})
              </Link>
            </TableCell>
          </TableRow>
          <TableRow>
            <TableCell className="text-left font-medium">
              {t('New village')}
            </TableCell>
            <TableCell className="text-left">
              <Link
                to={`../map?x=${report.summary.targetCoordinates.x}&y=${report.summary.targetCoordinates.y}`}
                className="text-link"
              >
                {report.summary.targetName} (
                {report.summary.targetCoordinates.x}|
                {report.summary.targetCoordinates.y})
              </Link>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </OverflowContainer>
  );
};
