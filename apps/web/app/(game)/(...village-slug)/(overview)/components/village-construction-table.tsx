import { useTranslation } from 'react-i18next';
import { FaLock } from 'react-icons/fa6';
import { ImHammer } from 'react-icons/im';
import { IoIosArrowRoundForward } from 'react-icons/io';
import { LuConstruction } from 'react-icons/lu';
import { MAX_BUILDING_QUEUE_LENGTH } from '@pillage-first/game-assets/utils/buildings';
import { ConstructionReadiness } from 'app/(game)/(...village-slug)/components/construction-readiness';
import { Countdown } from 'app/(game)/(...village-slug)/components/countdown';
import { useConstructionQueue } from 'app/(game)/(...village-slug)/hooks/construction/use-construction-queue';
import { useConstructionReadiness } from 'app/(game)/(...village-slug)/hooks/construction/use-construction-readiness';
import { getBuildingUpgradeQueueEntryKey } from 'app/(game)/(...village-slug)/providers/current-village-building-queue-context';
import { Button } from 'app/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';

export const VillageConstructionTable = () => {
  const { t } = useTranslation();
  const { getSlots, cancelBuildingUpgradeQueueEntry } = useConstructionQueue();
  const readiness = useConstructionReadiness();
  const slots = getSlots().slice(0, MAX_BUILDING_QUEUE_LENGTH);

  return (
    <div className="w-full overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{t('Building')}</TableHeaderCell>
            <TableHeaderCell>{t('Level')}</TableHeaderCell>
            <TableHeaderCell>{t('Time remaining')}</TableHeaderCell>
            <TableHeaderCell>{t('Actions')}</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {slots.map((slot) => {
            if (slot.type === 'building') {
              return (
                <TableRow key={getBuildingUpgradeQueueEntryKey(slot.event)}>
                  <TableCell>
                    <span className="inline-flex items-center gap-2">
                      <LuConstruction className="text-lg text-gray-500" />
                      <b>{t(`BUILDINGS.${slot.event.buildingId}.NAME`)}</b>
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {slot.event.level - 1}{' '}
                    <IoIosArrowRoundForward className="inline" />{' '}
                    {slot.event.level}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {'startsAt' in slot.event ? (
                      <Countdown
                        endsAt={slot.event.startsAt + slot.event.duration}
                      />
                    ) : (
                      <ConstructionReadiness
                        label={t('In queue')}
                        readiness={readiness?.get(slot.event.id)}
                      />
                    )}
                  </TableCell>
                  <TableCell>
                    <Button
                      onClick={() =>
                        cancelBuildingUpgradeQueueEntry(slot.event)
                      }
                      size="fit"
                    >
                      {t('Cancel')}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            }

            return (
              <TableRow
                key={slot.id}
                className="opacity-75"
              >
                <TableCell>
                  <span className="inline-flex items-center gap-2 text-gray-500">
                    {slot.status === 'free' ? (
                      <ImHammer className="text-base" />
                    ) : (
                      <FaLock className="text-base" />
                    )}
                    <span>{t('Empty')}</span>
                  </span>
                </TableCell>
                <TableCell>—</TableCell>
                <TableCell>—</TableCell>
                <TableCell>—</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
};
