import { use, useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { CombatDto } from '@pillage-first/types/dtos/combat';
import type { BattleStatistics } from '@pillage-first/types/models/battle';
import { OverflowContainer } from 'app/(game)/(...village-slug)/components/building-layout';
import type { BattleReport } from 'app/(game)/(...village-slug)/components/report/report';
import { ReportContext } from 'app/(game)/(...village-slug)/components/report/report';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { Icon } from 'app/components/icon';
import type { IconType } from 'app/components/icons/icons';
import { Text } from 'app/components/text';
import { Tooltip } from 'app/components/tooltip';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useIntl } from 'app/hooks/use-intl';

type StatisticsRowProps = {
  name: string;
  icons: [attacker: IconType, defender: IconType];
  values: [attacker: number, defender: number | null];
};

const StatisticsRow = ({ name, icons, values }: StatisticsRowProps) => {
  const { formatNumber } = useIntl();

  return (
    <TableRow>
      <TableCell className="text-left">{name}</TableCell>
      <TableCell className="text-left">
        <span className="inline-flex gap-2 items-center text-left">
          <Icon
            type={icons[0]}
            className="size-5"
          />
          {formatNumber(Math.round(values[0]))}
        </span>
      </TableCell>
      <TableCell className="text-left">
        <span className="inline-flex gap-2 items-center">
          <Icon
            type={icons[1]}
            className="size-5"
          />
          {values[1] === null ? '?' : formatNumber(Math.round(values[1]))}
        </span>
      </TableCell>
    </TableRow>
  );
};

type ResourcesLostCellProps = {
  stats: BattleStatistics | null;
};

const ResourcesLostCell = ({ stats }: ResourcesLostCellProps) => {
  const { formatNumber } = useIntl();
  const tooltipId = useId();

  if (stats === null) {
    return (
      <TableCell className="text-left">
        <span className="inline-flex items-center gap-2">
          <Icon
            type="unitCarryCapacity"
            className="size-5"
          />
          ?
        </span>
      </TableCell>
    );
  }

  return (
    <TableCell className="text-left">
      <button
        type="button"
        data-tooltip-id={tooltipId}
        className="inline-flex cursor-help items-center gap-2 underline decoration-dotted underline-offset-4"
      >
        <Icon
          type="unitCarryCapacity"
          className="size-5"
        />
        {formatNumber(stats.resourcesLost)}
      </button>
      <Tooltip
        id={tooltipId}
        positionStrategy="fixed"
      >
        <div className="grid grid-cols-[repeat(2,max-content)] gap-x-3 gap-y-1">
          <Resources resources={stats.resourcesLostByType} />
        </div>
      </Tooltip>
    </TableCell>
  );
};

export const BattleStatisticsTable = () => {
  const { t } = useTranslation();
  const { report: _report } = use(ReportContext);

  const report = _report as BattleReport | CombatDto;
  const { statistics } = report.battle;
  const { attacker, defender } = statistics;

  const rows: StatisticsRowProps[] = [
    {
      name: t('Combat strength'),
      icons: ['attack', 'defence'],
      values: [attacker.points, defender?.points ?? null],
    },
    {
      name: t('Supply before'),
      icons: ['wheat', 'wheat'],
      values: [attacker.supplyBefore, defender?.supplyBefore ?? null],
    },
    {
      name: t('Supply lost'),
      icons: ['wheat', 'wheat'],
      values: [attacker.supplyLost, defender?.supplyLost ?? null],
    },
  ];

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell
              colSpan={3}
              className="text-left col-span-full"
            >
              <div className="flex items-center justify-between gap-2">
                <Text>{t('Statistics')}</Text>
                <InformationPopover ariaLabel={t('Statistics')}>
                  <div className="flex flex-col gap-2">
                    <Text>
                      <strong>{t('Combat strength')}</strong> -{' '}
                      {t(
                        'Attack and defence points after bonuses. Defence depends on the mix of infantry and cavalry in the attacking army.',
                      )}
                    </Text>
                    <Text>
                      <strong>{t('Supply before')}</strong> -{' '}
                      {t(
                        'Total hourly wheat consumption of all troops before the battle.',
                      )}
                    </Text>
                    <Text>
                      <strong>{t('Supply lost')}</strong> -{' '}
                      {t(
                        'Hourly wheat consumption of all casualties, including hospitalized troops and those saved by bandages.',
                      )}
                    </Text>
                    <Text>
                      <strong>{t('Resources lost')}</strong> -{' '}
                      {t(
                        'Total wood, clay, iron and wheat needed to recruit the casualties again. Hospitalized troops count, but prisoners and troops saved by bandages do not.',
                      )}
                    </Text>
                  </div>
                </InformationPopover>
              </div>
            </TableHeaderCell>
          </TableRow>
        </TableHeader>

        <TableBody>
          <TableRow>
            <TableCell />
            <TableCell className="text-left">{t('Attacker')}</TableCell>
            <TableCell className="text-left">{t('Defender')}</TableCell>
          </TableRow>

          {rows.map((row) => (
            <StatisticsRow
              key={row.name}
              {...row}
            />
          ))}
          <TableRow>
            <TableCell className="text-left">{t('Resources lost')}</TableCell>
            <ResourcesLostCell stats={attacker} />
            <ResourcesLostCell stats={defender} />
          </TableRow>
        </TableBody>
      </Table>
    </OverflowContainer>
  );
};
