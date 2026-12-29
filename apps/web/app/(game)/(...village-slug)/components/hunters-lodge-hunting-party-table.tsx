import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import {
  calculateHuntersLodgeHuntCost,
  getHunterLodgeCatchableAnimals,
} from '@pillage-first/game-assets/utils/hunters-lodge';
import { OverflowContainer } from 'app/(game)/(...village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(...village-slug)/components/countdown';
import { useDeveloperSettings } from 'app/(game)/(...village-slug)/hooks/use-developer-settings';
import { useEventsByType } from 'app/(game)/(...village-slug)/hooks/use-events-by-type';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useIntl } from 'app/hooks/use-intl';

export const huntingPartyTiers = [
  { level: 1, name: 'Small' },
  { level: 2, name: 'Medium' },
  { level: 3, name: 'Large' },
  { level: 4, name: 'Great' },
  { level: 5, name: 'Grand' },
];

type EligibleAnimalsProps = {
  level: number;
};

export const EligibleAnimals = ({ level }: EligibleAnimalsProps) => {
  return (
    <div className="grid grid-cols-4 gap-y-2 justify-center">
      {getHunterLodgeCatchableAnimals(level).map((unitId) => (
        <Icon
          key={unitId}
          className="size-5"
          type={unitIdToUnitIconMapper(unitId)}
        />
      ))}
    </div>
  );
};

type WheatCostProps = {
  amount: number;
  availableAmount?: number;
};

export const WheatCost = ({ amount, availableAmount }: WheatCostProps) => {
  const { formatNumber } = useIntl();
  const isMissing = availableAmount !== undefined && amount > availableAmount;

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1',
        isMissing && 'text-destructive',
      )}
    >
      <Icon
        type="wheat"
        className="size-5"
      />
      {formatNumber(amount)}
    </span>
  );
};

export const HuntersLodgeHuntingPartyTable = () => {
  const { t } = useTranslation();
  const { eventsByType: huntingPartyEvents } =
    useEventsByType('huntersLodgeHunt');
  const { developerSettings } = useDeveloperSettings();
  const { isFreeHuntingPartiesEnabled } = developerSettings;

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{t('Party')}</TableHeaderCell>
            <TableHeaderCell>{t('Animals')}</TableHeaderCell>
            <TableHeaderCell>{t('Cost')}</TableHeaderCell>
            <TableHeaderCell>{t('Returns in')}</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {huntingPartyEvents.map((event) => {
            const party = huntingPartyTiers.find(
              ({ level }) => level === event.huntingPartyLevel,
            );

            const wheatCost = isFreeHuntingPartiesEnabled
              ? 0
              : calculateHuntersLodgeHuntCost(event.huntingPartyLevel)[3];

            return (
              <TableRow key={event.id}>
                <TableCell>{t(party?.name ?? 'Hunting party')}</TableCell>
                <TableCell>
                  <EligibleAnimals level={event.huntingPartyLevel} />
                </TableCell>
                <TableCell>
                  <WheatCost amount={wheatCost} />
                </TableCell>
                <TableCell>
                  <Countdown endsAt={event.resolvesAt} />
                </TableCell>
              </TableRow>
            );
          })}
          {huntingPartyEvents.length === 0 && (
            <TableRow>
              <TableCell colSpan={4}>
                {t('No hunting parties are currently active')}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </OverflowContainer>
  );
};
