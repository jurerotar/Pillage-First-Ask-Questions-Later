import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { sortTroops } from '@pillage-first/game-assets/utils/troops';
import type { ReportDto as ReportType } from '@pillage-first/types/dtos/report';
import { ReportContext } from 'app/(game)/(...village-slug)/components/report/report';
import {
  UnitTable,
  UnitTableLoot,
  UnitTablePlayer,
  UnitTableRow,
  UnitTableUnitIcons,
} from 'app/(game)/(...village-slug)/components/unit-table';

type GatheringExpeditionReport = Extract<
  ReportType,
  { type: 'gatheringExpedition' }
>;

export const GatheringExpeditionReportTable = () => {
  const { t } = useTranslation();
  const { report: _report } = use(ReportContext);
  const report = _report as GatheringExpeditionReport;
  const troops = sortTroops(report.tribe, report.units);

  let totalLoot = 0;

  for (const amount of report.loot) {
    totalLoot += amount;
  }

  return (
    <UnitTable tribe={report.tribe}>
      <UnitTablePlayer
        playerName={t('Gathering expedition')}
        tileName={report.summary.villageName}
        coordinates={report.summary.villageCoordinates}
      />
      <UnitTableUnitIcons />
      <UnitTableRow
        label={t('Sent troops')}
        troops={troops}
      />
      <UnitTableLoot
        loot={report.loot}
        totalCarryCapacity={totalLoot}
      />
    </UnitTable>
  );
};
