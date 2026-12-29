import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { ReportDto as ReportType } from '@pillage-first/types/dtos/report';
import { OverflowContainer } from 'app/(game)/(...village-slug)/components/building-layout';
import { ReportContext } from 'app/(game)/(...village-slug)/components/report/report';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';
import { Text } from 'app/components/text';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';

type ScheduledConstructionCancellationReport = Extract<
  ReportType,
  { type: 'scheduledConstructionCancellation' }
>;

export const ScheduledConstructionCancellationReportTable = () => {
  const { t } = useTranslation();
  const { report: _report } = use(ReportContext);
  const report = _report as ScheduledConstructionCancellationReport;
  const reason = t(
    `REPORTS.SCHEDULED_CONSTRUCTION_CANCELLATION_REASONS.${report.reason}`,
  );

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell
              colSpan={2}
              className="text-left"
            >
              <Text>{t('Scheduled construction cancelled')}</Text>
            </TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell className="text-left font-medium">
              {t('Building')}
            </TableCell>
            <TableCell className="text-left">
              {t(`BUILDINGS.${report.buildingId}.NAME`)}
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
              {t('Field')}
            </TableCell>
            <TableCell className="text-left">
              {report.buildingFieldId}
            </TableCell>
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
          <TableRow>
            <TableCell className="text-left font-medium">
              {t('Reason')}
            </TableCell>
            <TableCell className="text-left">{reason}</TableCell>
          </TableRow>
          {report.reasonDetail.type === 'missing-resources' && (
            <TableRow>
              <TableCell className="text-left font-medium">
                {t('Missing resources')}
              </TableCell>
              <TableCell className="text-left">
                <Resources resources={report.reasonDetail.missingResources} />
              </TableCell>
            </TableRow>
          )}
          {report.reasonDetail.type === 'missing-requirements' && (
            <TableRow>
              <TableCell className="text-left font-medium">
                {t('Missing requirements')}
              </TableCell>
              <TableCell className="text-left">
                <ul className="list-disc pl-4">
                  {report.reasonDetail.unmetRequirements.map((requirement) => {
                    if (requirement.type === 'or') {
                      return (
                        <li
                          key={`or:${requirement.requirements.map(({ buildingId }) => buildingId).join(':')}`}
                        >
                          {requirement.requirements
                            .map((alternative) =>
                              t(
                                '{{buildingName}} level {{requiredLevel}} required. Current level: {{currentLevel}}.',
                                {
                                  buildingName: t(
                                    `BUILDINGS.${alternative.buildingId}.NAME`,
                                  ),
                                  requiredLevel: alternative.requiredLevel,
                                  currentLevel: alternative.currentLevel ?? 0,
                                },
                              ),
                            )
                            .join(` ${t('or')} `)}
                        </li>
                      );
                    }

                    if (requirement.type === 'building') {
                      return (
                        <li
                          key={`${requirement.type}:${requirement.buildingId}`}
                        >
                          {t(
                            '{{buildingName}} level {{requiredLevel}} required. Current level: {{currentLevel}}.',
                            {
                              buildingName: t(
                                `BUILDINGS.${requirement.buildingId}.NAME`,
                              ),
                              requiredLevel: requirement.requiredLevel,
                              currentLevel: requirement.currentLevel ?? 0,
                            },
                          )}
                        </li>
                      );
                    }

                    if (requirement.type === 'tribe') {
                      return (
                        <li key={`${requirement.type}:${requirement.tribe}`}>
                          {t('Requires {{tribeName}} tribe.', {
                            tribeName: t(
                              `TRIBES.${requirement.tribe.toUpperCase()}`,
                            ),
                          })}
                        </li>
                      );
                    }

                    return (
                      <li key={`${requirement.type}:${requirement.amount}`}>
                        {t(
                          'Another {{buildingName}} cannot be queued until an existing one reaches max level.',
                          {
                            buildingName: t(
                              `BUILDINGS.${report.buildingId}.NAME`,
                            ),
                          },
                        )}
                      </li>
                    );
                  })}
                </ul>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </OverflowContainer>
  );
};
