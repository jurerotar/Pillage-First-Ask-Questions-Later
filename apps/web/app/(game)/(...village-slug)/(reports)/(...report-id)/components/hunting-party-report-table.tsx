import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { sortTroops } from '@pillage-first/game-assets/utils/troops';
import type { ReportDto as ReportType } from '@pillage-first/types/dtos/report';
import { ReportContext } from 'app/(game)/(...village-slug)/components/report/report';
import {
  UnitTable,
  UnitTablePlayer,
  UnitTableRow,
  UnitTableUnitIcons,
} from 'app/(game)/(...village-slug)/components/unit-table';

type HuntingPartyReport = Extract<ReportType, { type: 'huntingParty' }>;

export const HuntingPartyReportTable = () => {
  const { t } = useTranslation();
  const { report: _report } = use(ReportContext);
  const report = _report as HuntingPartyReport;
  const troops = sortTroops(report.tribe, report.units);

  return (
    <UnitTable tribe={report.tribe}>
      <UnitTablePlayer
        playerName={t('Hunting party')}
        tileName={report.summary.villageName}
        coordinates={report.summary.villageCoordinates}
      />
      <UnitTableUnitIcons />
      <UnitTableRow
        label={t('Captured animals')}
        troops={troops}
      />
    </UnitTable>
  );
};
