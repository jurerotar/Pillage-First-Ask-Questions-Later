import { use, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { sortTroops } from '@pillage-first/game-assets/utils/troops';
import type { ReportDto as ReportType } from '@pillage-first/types/dtos/report';
import { ReportContext } from 'app/(game)/(...village-slug)/components/report/report';
import {
  UnitTable,
  UnitTableRow,
  UnitTableTitle,
  UnitTableUnitIcons,
  UnitTableWheatConsumption,
} from 'app/(game)/(...village-slug)/components/unit-table';

type TroopMovementReport = Extract<ReportType, { type: 'movement' }>;

export const MovementReportTable = () => {
  const { t } = useTranslation();
  const { report: _report } = use(ReportContext);
  const report = _report as TroopMovementReport;
  const { movement } = report;

  const troops = useMemo(
    () => sortTroops(movement.tribe, movement.units),
    [movement.tribe, movement.units],
  );

  const title =
    movement.movementType === 'reinforcement'
      ? t('Reinforcement')
      : t('Relocation');

  const {
    originPlayerName,
    originPlayerSlug,
    originName,
    originCoordinates,
    targetPlayerName,
    targetPlayerSlug,
    targetName,
    targetCoordinates,
  } = report.summary;

  return (
    <UnitTable tribe={movement.tribe}>
      <UnitTableTitle>{title}</UnitTableTitle>
      <thead className="bg-muted border-b dark:border-border font-medium">
        <tr>
          <th
            colSpan={12}
            className="p-2 text-left font-medium"
          >
            {originPlayerSlug ? (
              <Link
                to={`../players/${originPlayerSlug}`}
                className="text-link"
              >
                {originPlayerName}
              </Link>
            ) : (
              originPlayerName
            )}{' '}
            {t('from')}{' '}
            <Link
              to={`../map?x=${originCoordinates.x}&y=${originCoordinates.y}`}
              className="text-link"
            >
              {originName} ({originCoordinates.x}|{originCoordinates.y})
            </Link>{' '}
            {t('to')}{' '}
            {targetPlayerName && targetPlayerSlug && (
              <span>
                <Link
                  to={`../players/${targetPlayerSlug}`}
                  className="text-link"
                >
                  {targetPlayerName}
                </Link>{' '}
              </span>
            )}
            <span>{`${t('from')} `}</span>
            <Link
              to={`../map?x=${targetCoordinates.x}&y=${targetCoordinates.y}`}
              className="text-link"
            >
              {targetName} ({targetCoordinates.x}|{targetCoordinates.y})
            </Link>
          </th>
        </tr>
      </thead>
      <UnitTableUnitIcons />
      <UnitTableRow
        label={t('Troops')}
        troops={troops}
      />
      <UnitTableWheatConsumption troops={troops} />
    </UnitTable>
  );
};
