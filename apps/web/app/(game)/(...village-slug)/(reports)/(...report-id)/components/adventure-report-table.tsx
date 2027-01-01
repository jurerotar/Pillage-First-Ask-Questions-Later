import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { sortTroops } from '@pillage-first/game-assets/utils/troops';
import type { ReportDto as ReportType } from '@pillage-first/types/dtos/report';
import { OverflowContainer } from 'app/(game)/(...village-slug)/components/building-layout';
import { ReportContext } from 'app/(game)/(...village-slug)/components/report/report';
import { ReportItem } from 'app/(game)/(...village-slug)/components/report/report-item';
import {
  UnitTable,
  UnitTablePlayer,
  UnitTableRow,
  UnitTableUnitIcons,
} from 'app/(game)/(...village-slug)/components/unit-table';
import { Text } from 'app/components/text';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useIntl } from 'app/hooks/use-intl';

type AdventureReport = Extract<ReportType, { type: 'adventure' }>;

export const AdventureReportTable = () => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { report: _report } = use(ReportContext);
  const report = _report as AdventureReport;
  const { adventureId, healthBefore, healthAfter, itemId, itemAmount } = report;
  const healthDifference = healthAfter - healthBefore;
  const hasHeroDied = healthAfter === 0;
  const experienceGained = hasHeroDied ? 0 : adventureId * 10;

  const formattedHealthDifference = `${healthDifference > 0 ? '+' : ''}${healthDifference}%`;

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell
              colSpan={2}
              className="text-left"
            >
              <Text>{t('Outcome')}</Text>
            </TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell className="text-left font-medium">
              {t('Health')}
            </TableCell>
            <TableCell className="text-left">
              {healthBefore}% → {healthAfter}% ({formattedHealthDifference})
            </TableCell>
          </TableRow>
          <TableRow>
            <TableCell className="text-left font-medium">
              {t('Experience')}
            </TableCell>
            <TableCell className="text-left">
              +{formatNumber(experienceGained)}
            </TableCell>
          </TableRow>
          {hasHeroDied ? (
            <TableRow>
              <TableCell
                colSpan={2}
                className="text-left text-red-500"
              >
                {t('Hero died.')}
              </TableCell>
            </TableRow>
          ) : (
            <TableRow>
              <TableCell className="text-left font-medium">
                {t('Item')}
              </TableCell>
              <TableCell className="text-left">
                {itemId === null || itemAmount === null ? (
                  t('Hero found nothing.')
                ) : (
                  <ReportItem
                    itemId={itemId}
                    itemAmount={itemAmount}
                  />
                )}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </OverflowContainer>
  );
};

export const AdventureHeroTable = () => {
  const { t } = useTranslation();
  const { report: _report } = use(ReportContext);
  const report = _report as AdventureReport;
  const { originVillageName, originCoordinates, tribe } = report.summary;
  const troops = sortTroops(tribe, [{ unitId: 'HERO', amount: 1 }]);

  return (
    <UnitTable tribe={tribe}>
      <UnitTablePlayer
        playerName={t('Adventure')}
        tileName={originVillageName}
        coordinates={originCoordinates}
      />
      <UnitTableUnitIcons />
      <UnitTableRow
        label={t('Troops')}
        troops={troops}
      />
    </UnitTable>
  );
};
