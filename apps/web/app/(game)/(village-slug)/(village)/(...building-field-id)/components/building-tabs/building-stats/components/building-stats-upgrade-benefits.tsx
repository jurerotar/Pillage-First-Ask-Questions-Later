import { use } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type CalculatedCumulativeEffect,
  calculateBuildingEffectValues,
  calculateTotalCulturePointsForLevel,
  calculateTotalPopulationForLevel,
  getBuildingDefinition,
} from '@pillage-first/game-assets/utils/buildings';
import { useEffectServerValue } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/hooks/use-effect-server-value';
import { buildingEffectUnits } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/constants/building-benefits';
import { BuildingFieldContext } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import { combineDefenceEffects } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/utils/combine-defence-effects';
import { formatBuildingEffectValue } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/utils/format-building-effect-value';
import {
  OverflowContainer,
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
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

type BenefitCellProps = {
  effect: CalculatedCumulativeEffect;
};

const BenefitCell = ({ effect }: BenefitCellProps) => {
  const { formatNumber } = useIntl();
  const { hasEffect, serverEffectValue } = useEffectServerValue(
    effect.effectId,
  );

  const value = formatBuildingEffectValue(
    formatNumber,
    effect,
    effect.currentLevelValue,
    hasEffect ? serverEffectValue : 1,
  );
  return <TableCell>{value.replace(/%$/, '')}</TableCell>;
};

export const BuildingStatsUpgradeBenefits = () => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { buildingField } = use(BuildingFieldContext);
  const tribe = useTribe();
  const { buildingId, level } = buildingField!;
  const building = getBuildingDefinition(buildingId);

  const effectsToShow = combineDefenceEffects(
    calculateBuildingEffectValues(building, 1, tribe),
  );

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Upgrade benefits')}</Text>}>
          <InformationPopover ariaLabel={t('Upgrade benefits')}>
            <Text>
              {t(
                'This section displays the benefits gained from upgrading a building at each level. It includes a breakdown of population, culture points, and other effects needed for each level from 1 upward.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent>
        <OverflowContainer>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell>{t('Level')}</TableHeaderCell>
                <TableHeaderCell>
                  <span className="inline-flex items-center gap-1 align-middle">
                    <Icon
                      className="inline-flex size-6"
                      type="population"
                    />
                  </span>
                </TableHeaderCell>
                <TableHeaderCell>
                  <span className="inline-flex items-center gap-1 align-middle">
                    <Icon
                      className="inline-flex size-6"
                      type="culturePoints"
                    />
                    /day
                  </span>
                </TableHeaderCell>
                {effectsToShow.map((effect) => (
                  <TableHeaderCell key={effect.effectId}>
                    <span className="inline-flex items-center gap-1 align-middle">
                      <Icon
                        className="inline-flex size-6"
                        type={effect.effectId}
                      />
                      {effect.type === 'base'
                        ? buildingEffectUnits.get(effect.effectId)
                        : '%'}
                    </span>
                  </TableHeaderCell>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.from({ length: building.maxLevel }, (_, index) => {
                const buildingLevel = index + 1;

                const totalPopulation = calculateTotalPopulationForLevel(
                  buildingId,
                  buildingLevel,
                );
                const totalCulturePoints = calculateTotalCulturePointsForLevel(
                  buildingId,
                  buildingLevel,
                );

                const currentEffectsToShow = combineDefenceEffects(
                  calculateBuildingEffectValues(building, buildingLevel, tribe),
                );

                return (
                  <TableRow
                    // biome-ignore lint/suspicious/noArrayIndexKey: It's a static list, it's fine
                    key={index}
                    {...(buildingLevel === level && {
                      className: 'bg-muted',
                    })}
                  >
                    <TableHeaderCell>{buildingLevel}</TableHeaderCell>
                    <TableCell>{formatNumber(totalPopulation)}</TableCell>
                    <TableCell>{formatNumber(totalCulturePoints)}</TableCell>
                    {currentEffectsToShow.map((effect) => (
                      <BenefitCell
                        key={effect.effectId}
                        effect={effect}
                      />
                    ))}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </OverflowContainer>
      </SectionContent>
    </Section>
  );
};
