import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { FaPen } from 'react-icons/fa6';
import { LuTrash } from 'react-icons/lu';
import { Link } from 'react-router';
import { getUnitsByTribe } from '@pillage-first/game-assets/utils/units';
import type { Coordinates } from '@pillage-first/types/models/coordinates';
import type { TroopAmounts } from '@pillage-first/types/models/troop';
import { formatNumber } from '@pillage-first/utils/format';
import {
  calculateDistanceBetweenPoints,
  roundToNDecimalPoints,
} from '@pillage-first/utils/math';
import { EditFarmListTargetModal } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/farm-list/edit-farm-list-target-modal';
import { useFarmListTargets } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/hooks/use-farm-list-targets';
import { useFarmLists } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/hooks/use-farm-lists';
import { OverflowContainer } from 'app/(game)/(village-slug)/components/building-layout';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import {
  getOasisBonusIconType,
  getOasisBonusLabel,
} from 'app/components/icons/utils/icons';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Pagination } from 'app/components/ui/pagination';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useDialog } from 'app/hooks/use-dialog';

type FarmListTargetsProps = {
  farmListId: number;
  villageCoordinates: Coordinates;
};

export const FarmListTargets = ({
  farmListId,
  villageCoordinates,
}: FarmListTargetsProps) => {
  const { t } = useTranslation();
  const { targets } = useFarmListTargets(farmListId);
  const { removeTileFromFarmList } = useFarmLists();
  const tribe = useTribe();

  const targetsByDistance = useMemo(() => {
    return targets
      .map((target) => ({
        ...target,
        distance: calculateDistanceBetweenPoints(
          villageCoordinates,
          target.coordinates,
        ),
      }))
      .toSorted((a, b) => a.distance - b.distance);
  }, [targets, villageCoordinates]);

  const {
    data: targetToEdit,
    openModal: openEditModal,
    closeModal: closeEditModal,
  } = useDialog<{ tileId: number; title: string; troops: TroopAmounts }>();
  const pagination = usePagination(targetsByDistance, 10);

  if (targets.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 text-sm">
        <Text className="text-muted-foreground">
          {t('No targets in this farm list.')}
        </Text>
        <Text variant="link">
          <Link to="../map">{t('Add targets from the map')}</Link>
        </Text>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <OverflowContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{t('Target')}</TableHeaderCell>
              <TableHeaderCell>{t('Troops')}</TableHeaderCell>
              <TableHeaderCell>{t('Actions')}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.currentPageItems.map(
              ({
                tileId,
                type,
                coordinates: { x, y },
                villageName,
                resource,
                bonusType,
                distance,
                troops,
              }) => {
                const name =
                  type === 'oasis'
                    ? t('Oasis')
                    : (villageName ?? t('Abandoned valley'));

                return (
                  <TableRow key={tileId}>
                    <TableCell>
                      <span className="inline-flex items-center gap-2 leading-5">
                        {name}
                        {resource !== null && bonusType !== null && (
                          <span className="inline-flex items-center gap-1">
                            <Icon
                              className="size-4"
                              type={getOasisBonusIconType(resource, bonusType)}
                            />
                            {getOasisBonusLabel(bonusType)}
                          </span>
                        )}
                      </span>
                      <span className="flex justify-center gap-1 text-xs whitespace-nowrap">
                        <Link
                          to={`../map?x=${x}&y=${y}`}
                          className="text-link"
                        >
                          ({x}|{y})
                        </Link>
                        <span className="text-muted-foreground">
                          {t('{{count}} fields', {
                            count: roundToNDecimalPoints(distance),
                          })}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="mx-auto flex max-w-20 flex-wrap justify-center gap-x-2 text-sm sm:max-w-64">
                        {getUnitsByTribe(tribe)
                          .filter(({ id }) => troops[id])
                          .map(({ id }) => (
                            <span
                              key={id}
                              className="inline-flex items-center gap-0.5"
                            >
                              <Icon
                                className="size-4"
                                type={unitIdToUnitIconMapper(id)}
                              />
                              {formatNumber(troops[id]!)}
                            </span>
                          ))}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={t('Edit {{name}} ({{x}}|{{y}})', {
                            name,
                            x,
                            y,
                          })}
                          onClick={() =>
                            openEditModal({
                              tileId,
                              title: `${name} (${x}|${y})`,
                              troops,
                            })
                          }
                        >
                          <FaPen className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                          aria-label={t('Remove {{name}} ({{x}}|{{y}})', {
                            name,
                            x,
                            y,
                          })}
                          onClick={() =>
                            removeTileFromFarmList({ farmListId, tileId })
                          }
                        >
                          <LuTrash className="size-4" />
                        </Button>
                      </span>
                    </TableCell>
                  </TableRow>
                );
              },
            )}
          </TableBody>
        </Table>
      </OverflowContainer>
      {pagination.pageCount > 1 && (
        <div className="flex justify-end">
          <Pagination {...pagination} />
        </div>
      )}
      {targetToEdit && (
        <EditFarmListTargetModal
          farmListId={farmListId}
          {...targetToEdit}
          onClose={closeEditModal}
        />
      )}
    </div>
  );
};
