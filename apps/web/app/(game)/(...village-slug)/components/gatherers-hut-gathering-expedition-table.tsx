import { useTranslation } from 'react-i18next';
import { calculateGatherersHutGatheringResources } from '@pillage-first/game-assets/utils/gatherers-hut';
import { getTroopAmount } from '@pillage-first/types/models/troop';
import { OverflowContainer } from 'app/(game)/(...village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(...village-slug)/components/countdown';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';
import { useEventsByType } from 'app/(game)/(...village-slug)/hooks/use-events-by-type';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useIntl } from 'app/hooks/use-intl';

export const GatherersHutGatheringExpeditionTable = () => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { eventsByType: gatheringExpeditionEvents } = useEventsByType(
    'gatherersHutGatheringTrip',
  );

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{t('Party')}</TableHeaderCell>
            <TableHeaderCell>{t('Expected resources')}</TableHeaderCell>
            <TableHeaderCell>{t('Returns in')}</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {gatheringExpeditionEvents.map((event) => {
            const troopAmount = getTroopAmount(event.troops);

            return (
              <TableRow key={event.id}>
                <TableCell>{formatNumber(troopAmount)}</TableCell>
                <TableCell>
                  <span className="inline-flex gap-2">
                    <Resources
                      resources={calculateGatherersHutGatheringResources(
                        troopAmount,
                      )}
                    />
                  </span>
                </TableCell>
                <TableCell>
                  <Countdown endsAt={event.resolvesAt} />
                </TableCell>
              </TableRow>
            );
          })}
          {gatheringExpeditionEvents.length === 0 && (
            <TableRow>
              <TableCell colSpan={3}>
                {t('No gathering expeditions are currently active')}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </OverflowContainer>
  );
};
