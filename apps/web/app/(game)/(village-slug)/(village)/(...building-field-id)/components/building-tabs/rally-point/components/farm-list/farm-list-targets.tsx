import { useTranslation } from 'react-i18next';
import { LuTrash } from 'react-icons/lu';
import { Link } from 'react-router';
import { useFarmListTargets } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/hooks/use-farm-list-targets';
import { useFarmLists } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/hooks/use-farm-lists';
import { OverflowContainer } from 'app/(game)/(village-slug)/components/building-layout';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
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
};

export const FarmListTargets = ({ farmListId }: FarmListTargetsProps) => {
  const { t } = useTranslation();
  const { targets } = useFarmListTargets(farmListId);
  const { removeTileFromFarmList } = useFarmLists();
  const pagination = usePagination(targets, 10);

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
              <TableHeaderCell>{t('Coordinates')}</TableHeaderCell>
              <TableHeaderCell>{t('Actions')}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.currentPageItems.map(
              ({ tileId, type, coordinates: { x, y }, villageName }) => {
                const name =
                  type === 'oasis'
                    ? t('Oasis')
                    : (villageName ?? t('Abandoned valley'));

                return (
                  <TableRow key={tileId}>
                    <TableCell>{name}</TableCell>
                    <TableCell>
                      <Text variant="link">
                        <Link to={`../map?x=${x}&y=${y}`}>
                          ({x} | {y})
                        </Link>
                      </Text>
                    </TableCell>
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
