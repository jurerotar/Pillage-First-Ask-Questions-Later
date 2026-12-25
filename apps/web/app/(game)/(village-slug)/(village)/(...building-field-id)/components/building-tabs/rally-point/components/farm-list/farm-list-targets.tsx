import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { LuTrash } from 'react-icons/lu';
import { Link } from 'react-router';
import type { Coordinates } from '@pillage-first/types/models/coordinates';
import {
  calculateDistanceBetweenPoints,
  roundToNDecimalPoints,
} from '@pillage-first/utils/math';
import { useFarmListTargets } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/hooks/use-farm-list-targets';
import { useFarmLists } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/hooks/use-farm-lists';
import { OverflowContainer } from 'app/(game)/(village-slug)/components/building-layout';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { Icon } from 'app/components/icon';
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
              <TableHeaderCell>{t('Distance')}</TableHeaderCell>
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
              }) => {
                const name =
                  type === 'oasis'
                    ? t('Oasis')
                    : (villageName ?? t('Abandoned valley'));

                return (
                  <TableRow key={tileId}>
                    <TableCell>
                      <span className="inline-flex items-center gap-2">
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
                      <Text variant="link">
                        <Link to={`../map?x=${x}&y=${y}`}>
                          ({x} | {y})
                        </Link>
                      </Text>
                    </TableCell>
                    <TableCell>{roundToNDecimalPoints(distance)}</TableCell>
                    <TableCell>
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
    </div>
  );
};
