import { useTranslation } from 'react-i18next';
import type { EventReference } from '@pillage-first/types/models/game-event';
import { OverflowContainer } from 'app/(game)/(village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { ErrorBag } from 'app/(game)/(village-slug)/components/error-bag';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useEventsByType } from 'app/(game)/(village-slug)/hooks/use-events-by-type';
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
import { useCancelUnitImprovement } from '../hooks/use-cancel-unit-improvement-event';

export const SmithyImprovementTable = () => {
  const { t } = useTranslation();
  const {
    isOpen: isCancelImprovementDialogOpen,
    openModal,
    closeModal,
    data,
  } = useDialog<EventReference>();
  const { mutate: cancelUnitImprovement } = useCancelUnitImprovement();
  const { currentVillage } = useCurrentVillage();
  const { eventsByType: unitImprovementEvents } =
    useEventsByType('unitImprovement');

  const currentVillageUnitImprovementEvents = unitImprovementEvents.filter(
    ({ villageId }) => currentVillage.id === villageId,
  );
  const hasOngoingCurrentVillageImprovementEvents =
    currentVillageUnitImprovementEvents.length > 0;

  const onImprovementCancel = (upgradeEventId: number) => {
    openModal({ eventId: upgradeEventId });
  };

  const eventIdToBeCancelled = data?.eventId;

  const mainEventToBeCancelled = unitImprovementEvents.find(
    (upgradeEvent) => upgradeEvent.id === eventIdToBeCancelled,
  );
  const allEventsToBeCancelled = unitImprovementEvents.filter(
    (upgradeEvent) =>
      upgradeEvent.type === mainEventToBeCancelled?.type &&
      upgradeEvent.level >= mainEventToBeCancelled?.level,
  );

  const errorBag = allEventsToBeCancelled.map((improvementEventToBeCancelled) =>
    t('{{unitName}} level {{previousLevel}} to level {{level}}.', {
      unitName: t(`UNITS.${improvementEventToBeCancelled.unitId}.NAME`, {
        count: 1,
      }),
      previousLevel: improvementEventToBeCancelled.level - 1,
      level: improvementEventToBeCancelled.level,
    }),
  );

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{t('Unit')}</TableHeaderCell>
            <TableHeaderCell>{t('Level')}</TableHeaderCell>
            <TableHeaderCell>{t('Remaining time')}</TableHeaderCell>
            <TableHeaderCell>{t('Actions')}</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {hasOngoingCurrentVillageImprovementEvents &&
            currentVillageUnitImprovementEvents.map((improvementEvent) => {
              return (
                <TableRow key={improvementEvent.id}>
                  <TableCell>
                    {t(`UNITS.${improvementEvent.unitId}.NAME`, {
                      count: 1,
                    })}
                  </TableCell>
                  <TableCell>{improvementEvent.level}</TableCell>
                  <TableCell>
                    <Countdown
                      endsAt={
                        improvementEvent.startsAt + improvementEvent.duration
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Button
                      onClick={() => onImprovementCancel(improvementEvent.id)}
                      size="fit"
                    >
                      {t('Cancel')}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          {!hasOngoingCurrentVillageImprovementEvents && (
            <TableRow>
              <TableCell colSpan={4}>
                {t(
                  'No improvements are currently taking place in this village',
                )}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      {eventIdToBeCancelled && (
        <ConfirmationDialog
          open={isCancelImprovementDialogOpen}
          title={t('Cancel unit improvement')}
          description={t('Following upgrades will be canceled.')}
          confirmLabel={t('Confirm')}
          confirmVariant="default"
          onClose={closeModal}
          onConfirm={() =>
            cancelUnitImprovement({ eventId: eventIdToBeCancelled })
          }
        >
          <ErrorBag errorBag={errorBag} />
        </ConfirmationDialog>
      )}
    </OverflowContainer>
  );
};
