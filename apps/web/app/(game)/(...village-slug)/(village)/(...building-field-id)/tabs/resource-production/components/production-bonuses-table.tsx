import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { getItemDefinition } from '@pillage-first/game-assets/utils/items';
import { tileIdToCoordinates } from '@pillage-first/utils/map';
import type { ProductionTableProps } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/resource-production/components/production-overview';
import type { ProductionBreakdown } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/resource-production/utils/calculate-production-breakdown';
import {
  OverflowContainer,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { Text } from 'app/components/text';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';

const formatBonus = (number: number): number => {
  return Math.trunc(number * 10_000) / 100;
};

type ProductionBonusesTableProps = ProductionTableProps &
  ProductionBreakdown['bonuses'];

export const ProductionBonusesTable = ({
  mapSize,
  buildingFieldById,
  hasBonuses,
  boostedHeroBonusEffects,
  boostedArtifactBonusEffects,
  boostedOasisBonusEffects,
  boostedBuildingBonusEffects,
}: ProductionBonusesTableProps) => {
  const { t } = useTranslation();
  return (
    <SectionContent>
      <Text as="h2">{t('Production bonuses')}</Text>
      <OverflowContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>
                <Text>{t('Type')}</Text>
              </TableHeaderCell>
              <TableHeaderCell>
                <Text>{t('Source')}</Text>
              </TableHeaderCell>
              <TableHeaderCell>
                <Text>{t('Amount')}</Text>
              </TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!hasBonuses && (
              <TableRow>
                <TableCell colSpan={3}>
                  <Text>{t('No production bonuses')}</Text>
                </TableCell>
              </TableRow>
            )}
            {hasBonuses && (
              <>
                {boostedHeroBonusEffects.map(({ id, value }) => (
                  <TableRow key={id}>
                    <TableCell>
                      <Text>{t('Hero')}</Text>
                    </TableCell>
                    <TableCell>
                      <Text>-</Text>
                    </TableCell>
                    <TableCell>
                      <Text>{formatBonus(value - 1)}%</Text>
                    </TableCell>
                  </TableRow>
                ))}
                {boostedArtifactBonusEffects.map(
                  ({ value, sourceSpecifier }) => {
                    const { name } = getItemDefinition(sourceSpecifier!);

                    return (
                      <TableRow key={sourceSpecifier}>
                        <TableCell>
                          <Text>{t('Artifact')}</Text>
                        </TableCell>
                        <TableCell>
                          <Text>{t(`ITEMS.${name}.NAME`)}</Text>
                        </TableCell>
                        <TableCell>
                          <Text>{formatBonus(value - 1)}%</Text>
                        </TableCell>
                      </TableRow>
                    );
                  },
                )}
                {boostedOasisBonusEffects.map(({ value, sourceSpecifier }) => {
                  const { x, y } = tileIdToCoordinates(
                    sourceSpecifier!,
                    mapSize,
                  );
                  return (
                    <TableRow key={sourceSpecifier}>
                      <TableCell>
                        <Text>{t('Oasis')}</Text>
                      </TableCell>
                      <TableCell>
                        <Text variant="link">
                          <Link to={`../map?x=${x}&y=${y}`}>
                            ({x} | {y})
                          </Link>
                        </Text>
                      </TableCell>
                      <TableCell>
                        <Text>{formatBonus(value - 1)}%</Text>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {boostedBuildingBonusEffects.map(
                  ({ value, sourceSpecifier }) => {
                    const { buildingId } = buildingFieldById.get(
                      sourceSpecifier!,
                    )!;

                    return (
                      <TableRow key={sourceSpecifier}>
                        <TableCell>
                          <Text>{t('Building')}</Text>
                        </TableCell>
                        <TableCell>
                          <Text>{t(`BUILDINGS.${buildingId}.NAME`)}</Text>
                        </TableCell>
                        <TableCell>
                          <Text>{formatBonus(value - 1)}%</Text>
                        </TableCell>
                      </TableRow>
                    );
                  },
                )}
              </>
            )}
          </TableBody>
        </Table>
      </OverflowContainer>
    </SectionContent>
  );
};
