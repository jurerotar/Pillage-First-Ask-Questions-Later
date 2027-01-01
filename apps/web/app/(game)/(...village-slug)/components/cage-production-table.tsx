import { useTranslation } from 'react-i18next';
import { OverflowContainer } from 'app/(game)/(...village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(...village-slug)/components/countdown';
import type {
  CageProductionBatch,
  CageProductionEventType,
} from 'app/(game)/(...village-slug)/hooks/use-cage-production-queue';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useIntl } from 'app/hooks/use-intl';

type CageProductionTableProps = {
  type: CageProductionEventType;
  batches: CageProductionBatch[];
};

export const CageProductionTable = ({
  type,
  batches,
}: CageProductionTableProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const isAnimalCage = type === 'animalCageProduction';

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{t('Item')}</TableHeaderCell>
            <TableHeaderCell>{t('Amount')}</TableHeaderCell>
            <TableHeaderCell>{t('Ready in')}</TableHeaderCell>
            <TableHeaderCell>{t('Next in')}</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {batches.map(({ batchId, amount, resolvesAt, nextAt }) => (
            <TableRow key={batchId}>
              <TableCell>
                <span className="inline-flex gap-2 items-center">
                  <Icon
                    className="size-5"
                    type="trapperCapacity"
                  />
                  {isAnimalCage
                    ? t('ITEMS.ANIMAL_CAGE.NAME', { count: amount })
                    : t('Trapper cages')}
                </span>
              </TableCell>
              <TableCell>{formatNumber(amount)}</TableCell>
              <TableCell>
                <Countdown endsAt={resolvesAt} />
              </TableCell>
              <TableCell>
                <Countdown endsAt={nextAt} />
              </TableCell>
            </TableRow>
          ))}
          {batches.length === 0 && (
            <TableRow>
              <TableCell colSpan={4}>
                <Text>
                  {isAnimalCage
                    ? t('No animal cages are currently being built')
                    : t('No Trapper cages are currently being built')}
                </Text>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </OverflowContainer>
  );
};
