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

type BaseProductionTableProps = ProductionTableProps &
  ProductionBreakdown['production'];

export const BaseProductionTable = ({
  mapSize,
  buildingFieldById,
  hasBaseProduction,
  baseHeroEffectsWithServerModifier,
  baseArtifactsEffectsWithServerModifier,
  baseOasisEffectsWithServerModifier,
  baseBuildingEffectsWithServerModifier,
  absoluteBonusBuildingEffectValues,
  baseTroopEffectsWithConsumptionModifier,
  summedBaseEffects,
  summedAbsoluteBonusEffects,
  total,
}: BaseProductionTableProps) => {
  const { t } = useTranslation();
  return (
    <SectionContent>
      <Text as="h2">{t('Base production')}</Text>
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
              <TableHeaderCell>
                <Text>{t('Bonus')}</Text>
              </TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!hasBaseProduction && (
              <TableRow>
                <TableCell colSpan={3}>
                  <Text>{t('No resource production')}</Text>
                </TableCell>
              </TableRow>
            )}
            {hasBaseProduction && (
              <>
                {baseHeroEffectsWithServerModifier.map(({ id, value }) => (
                  <TableRow key={id}>
                    <TableCell>
                      <Text>{t('Hero')}</Text>
                    </TableCell>
                    <TableCell>
                      <Text>{t('Hero')}</Text>
                    </TableCell>
                    <TableCell>
                      <Text>{value}</Text>
                    </TableCell>
                    <TableCell>
                      <Text>-</Text>
                    </TableCell>
                  </TableRow>
                ))}
                {baseArtifactsEffectsWithServerModifier.map(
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
                          <Text>{value}</Text>
                        </TableCell>
                        <TableCell>
                          <Text>0</Text>
                        </TableCell>
                      </TableRow>
                    );
                  },
                )}
                {baseOasisEffectsWithServerModifier.map(
                  ({ value, sourceSpecifier }) => {
                    // Source specifier in oasis effects is actually id of the oasis. Ids are calculated from coordinates,
                    // so we can reverse engineer coordinates without having to manually fetch them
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
                          <Text>{value}</Text>
                        </TableCell>
                        <TableCell>
                          <Text>0</Text>
                        </TableCell>
                      </TableRow>
                    );
                  },
                )}
                {baseBuildingEffectsWithServerModifier.map(
                  ({ value, sourceSpecifier }, index) => {
                    const buildingField = buildingFieldById.get(
                      sourceSpecifier!,
                    );

                    return (
                      <TableRow key={sourceSpecifier}>
                        <TableCell>
                          <Text>{t('Building')}</Text>
                        </TableCell>
                        <TableCell>
                          <Text>
                            {buildingField
                              ? t(`BUILDINGS.${buildingField.buildingId}.NAME`)
                              : t('Population')}
                          </Text>
                        </TableCell>
                        <TableCell>
                          <Text>{value}</Text>
                        </TableCell>
                        <TableCell>
                          <Text>
                            {absoluteBonusBuildingEffectValues[index]}
                          </Text>
                        </TableCell>
                      </TableRow>
                    );
                  },
                )}
                {baseTroopEffectsWithConsumptionModifier.map(
                  ({ value, sourceSpecifier }) => (
                    <TableRow key={`troops-${sourceSpecifier}`}>
                      <TableCell>
                        <Text>{t('Troops')}</Text>
                      </TableCell>
                      <TableCell>
                        <Text>{t('Troop upkeep')}</Text>
                      </TableCell>
                      <TableCell>
                        <Text>{value}</Text>
                      </TableCell>
                      <TableCell>
                        <Text>0</Text>
                      </TableCell>
                    </TableRow>
                  ),
                )}
              </>
            )}
            <TableRow className="font-medium">
              <TableCell colSpan={2}>
                <Text>{t('Sum')}</Text>
              </TableCell>
              <TableCell>
                <Text>{summedBaseEffects}</Text>
              </TableCell>
              <TableCell>
                <Text>{summedAbsoluteBonusEffects}</Text>
              </TableCell>
            </TableRow>
            <TableRow className="font-medium">
              <TableCell colSpan={2}>
                <Text>{t('Total')}</Text>
              </TableCell>
              <TableCell colSpan={2}>
                <Text>{total}</Text>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </OverflowContainer>
    </SectionContent>
  );
};
