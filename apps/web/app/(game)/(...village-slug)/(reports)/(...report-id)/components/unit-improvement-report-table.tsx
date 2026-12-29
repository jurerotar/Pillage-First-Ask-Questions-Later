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

type UnitImprovementReport = Extract<ReportType, { type: 'unitImprovement' }>;

export const UnitImprovementReportTable = () => {
  const { t } = useTranslation();
  const { report: _report } = use(ReportContext);
  const report = _report as UnitImprovementReport;

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell
              colSpan={2}
              className="text-left"
            >
              <Text>{t('Unit improvement')}</Text>
            </TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell className="text-left font-medium">{t('Unit')}</TableCell>
            <TableCell className="text-left">
              {t(`UNITS.${report.unitId}.NAME`)}
            </TableCell>
          </TableRow>
          <TableRow>
            <TableCell className="text-left font-medium">
              {t('Level')}
            </TableCell>
            <TableCell className="text-left">{report.level}</TableCell>
          </TableRow>
          <TableRow>
            <TableCell className="text-left font-medium">
              {t('Village')}
            </TableCell>
            <TableCell className="text-left">
              <Link
                to={`../map?x=${report.summary.villageCoordinates.x}&y=${report.summary.villageCoordinates.y}`}
                className="text-link"
              >
                {report.summary.villageName} (
                {report.summary.villageCoordinates.x}|
                {report.summary.villageCoordinates.y})
              </Link>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </OverflowContainer>
  );
};
