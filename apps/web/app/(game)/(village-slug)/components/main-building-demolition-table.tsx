import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { IoIosArrowRoundForward } from 'react-icons/io';
import type { EventReference } from '@pillage-first/types/models/game-event';
import { OverflowContainer } from 'app/(game)/(village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { useCancelDemolition } from 'app/(game)/(village-slug)/hooks/use-cancel-demolition';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { Button } from 'app/components/ui/button';
import { ConfirmationDialog } from 'app/components/ui/confirmation-dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useDialog } from 'app/hooks/use-dialog';

export const MainBuildingDemolitionTable = () => {
  const { t } = useTranslation();
  const {
    isOpen: isCancelDemolitionDialogOpen,
    openModal,
    closeModal,
    data,
  } = useDialog<EventReference>();
  const { buildingDowngradeEvents } = use(CurrentVillageBuildingQueueContext);
  const { mutate: cancelDemolition } = useCancelDemolition();

  const hasDemolitionEvents = buildingDowngradeEvents.length > 0;
  const eventIdToBeCancelled = data?.eventId;

  const onDemolitionCancel = (eventId: number) => {
    openModal({ eventId });
  };

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{t('Building')}</TableHeaderCell>
            <TableHeaderCell>{t('Level')}</TableHeaderCell>
            <TableHeaderCell>{t('Duration')}</TableHeaderCell>
            <TableHeaderCell>{t('Actions')}</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {hasDemolitionEvents &&
            buildingDowngradeEvents.map((event) => (
              <TableRow key={event.id}>
                <TableCell>{t(`BUILDINGS.${event.buildingId}.NAME`)}</TableCell>
                <TableCell className="whitespace-nowrap">
                  {event.previousLevel}{' '}
                  <IoIosArrowRoundForward className="inline" /> {event.level}
                </TableCell>
                <TableCell>
                  <Countdown endsAt={event.startsAt + event.duration} />
                </TableCell>
                <TableCell>
                  <Button
                    onClick={() => onDemolitionCancel(event.id)}
                    size="fit"
                  >
                    {t('Cancel')}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          {!hasDemolitionEvents && (
            <TableRow>
              <TableCell colSpan={4}>
                {t('No demolition is currently taking place')}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      {eventIdToBeCancelled && (
        <ConfirmationDialog
          open={isCancelDemolitionDialogOpen}
          title={t('Cancel demolition')}
          description={t('Are you sure you want to cancel this demolition?')}
          confirmLabel={t('Confirm')}
          confirmVariant="default"
          onClose={closeModal}
          onConfirm={() => cancelDemolition()}
        />
      )}
    </OverflowContainer>
  );
};
