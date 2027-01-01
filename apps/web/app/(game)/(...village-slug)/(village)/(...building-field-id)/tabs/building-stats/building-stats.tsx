import {
  type ComponentProps,
  type PropsWithChildren,
  use,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  type CalculatedCumulativeEffect,
  calculateBuildingCostForLevel,
  calculateBuildingDurationForLevel,
  calculateTotalCulturePointsForLevel,
  calculateTotalPopulationForLevel,
  getBuildingDefinition,
} from '@pillage-first/game-assets/utils/buildings';
import { buildingEffectUnits } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/constants/building-benefits';
import { useEffectServerValue } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/hooks/use-effect-server-value';
import { BuildingFieldContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import { Bookmark } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/bookmark';
import { calculateBuildingBenefits } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/utils/calculate-building-benefits';
import { formatBuildingEffectValue } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/utils/format-building-effect-value';
import {
  OverflowContainer,
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useEffects } from 'app/(game)/(...village-slug)/hooks/use-effects';
import { useTribe } from 'app/(game)/(...village-slug)/hooks/use-tribe';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'app/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useIntl } from 'app/hooks/use-intl';
import { formatTime } from 'app/utils/time';

const resources = ['wood', 'clay', 'iron', 'wheat'] as const;

type InlineValueProps = PropsWithChildren<{
  icon: ComponentProps<typeof Icon>['type'];
}>;

const InlineValue = ({ icon, children }: InlineValueProps) => (
  <li className="inline-flex items-center gap-0.5 whitespace-nowrap lg:gap-1 lg:not-last:after:text-muted-foreground lg:not-last:after:content-['/']">
    <Icon
      className="inline-flex size-4 shrink-0 lg:size-5"
      type={icon}
    />
    <span>{children}</span>
  </li>
);

type BenefitCellProps = {
  effect: CalculatedCumulativeEffect;
};

const BenefitCell = ({ effect }: BenefitCellProps) => {
  const intl = useIntl();
  const { hasEffect, serverEffectValue } = useEffectServerValue(
    effect.effectId,
  );

  const value = formatBuildingEffectValue(
    intl,
    effect,
    effect.currentLevelValue,
    hasEffect ? serverEffectValue : 1,
  );
  return <TableCell>{value.replace(/%$/, '')}</TableCell>;
};

type BenefitHeaderCellProps = PropsWithChildren<{
  icon: ComponentProps<typeof Icon>['type'];
}>;

const BenefitHeaderCell = ({ icon, children }: BenefitHeaderCellProps) => (
  <TableHeaderCell className="first:border-l">
    <span className="inline-flex items-center gap-0.5 align-middle max-lg:flex-col lg:gap-1">
      <Icon
        className="inline-flex size-5 shrink-0 lg:size-6"
        type={icon}
      />
      {children}
    </span>
  </TableHeaderCell>
);

export const BuildingStats = () => {
  const { t } = useTranslation();
  const { formatNumber } = useIntl();
  const { buildingField } = use(BuildingFieldContext);
  const { currentVillage } = useCurrentVillage();
  const { effects } = useEffects(currentVillage.tileId);
  const tribe = useTribe();

  const [mainBuildingLevel, setMainBuildingLevel] = useState<number>(1);

  const { buildingId, level } = buildingField!;
  const building = getBuildingDefinition(buildingId);
  const effectsToShow = calculateBuildingBenefits(building, 1, tribe);

  const buildingDurationServerEffect = effects.find(
    ({ id, scope }) => id === 'buildingDuration' && scope === 'server',
  )!;

  const mainBuildingDefinition = getBuildingDefinition('MAIN_BUILDING');
  const buildingDurationModifier =
    mainBuildingDefinition.effects(tribe)[0].valuesPerLevel[mainBuildingLevel] *
    buildingDurationServerEffect.value;

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Upgrade details')}</Text>}>
          <Bookmark tab="upgrade-cost" />
          <InformationPopover ariaLabel={t('Upgrade details')}>
            <Text>
              {t(
                'This section displays the resource costs required to upgrade a building at each level. It includes a breakdown of wood, clay, iron, and wheat needed for each level from 1 upward.',
              )}
            </Text>
            <Text>
              {t(
                'This section displays the time required to upgrade a building at each level, with consideration of the level of your Main Building, artifacts and any other building duration reduction effects.',
              )}
            </Text>
            <Text>
              {t(
                'This section displays the benefits gained from upgrading a building at each level. It includes a breakdown of population, culture points, and other effects needed for each level from 1 upward.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent>
        <div className="flex gap-4 items-center">
          <Text className="font-medium">{t('Main building level')}:</Text>
          <Select
            onValueChange={(value) => {
              setMainBuildingLevel(Number.parseInt(value, 10));
            }}
            value={mainBuildingLevel.toString()}
          >
            <SelectTrigger
              title={t('Main building level')}
              aria-label={t('Main building level')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: mainBuildingDefinition.maxLevel }).map(
                (_, index) => (
                  <SelectItem
                    // biome-ignore lint/suspicious/noArrayIndexKey: It's a static list, it's fine
                    key={index}
                    value={(index + 1).toString()}
                  >
                    {index + 1}
                  </SelectItem>
                ),
              )}
            </SelectContent>
          </Select>
        </div>
      </SectionContent>
      <SectionContent>
        <OverflowContainer>
          <Table
            className="tabular-nums max-lg:text-xs"
            shouldFitSmallScreens
          >
            <TableHeader>
              <TableRow>
                <TableHeaderCell rowSpan={2}>{t('Level')}</TableHeaderCell>
                <TableHeaderCell rowSpan={2}>{t('Cost')}</TableHeaderCell>
                <TableHeaderCell rowSpan={2}>{t('Duration')}</TableHeaderCell>
                <TableHeaderCell colSpan={effectsToShow.length + 2}>
                  {t('Benefits')}
                </TableHeaderCell>
              </TableRow>
              <TableRow>
                <BenefitHeaderCell icon="population" />
                <BenefitHeaderCell icon="culturePoints">
                  {t('/day')}
                </BenefitHeaderCell>
                {effectsToShow.map((effect) => (
                  <BenefitHeaderCell
                    icon={effect.effectId}
                    key={effect.effectId}
                  >
                    {effect.type === 'base'
                      ? buildingEffectUnits.get(effect.effectId)
                      : '%'}
                  </BenefitHeaderCell>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.from({ length: building.maxLevel }, (_, index) => {
                const buildingLevel = index + 1;
                const cost = calculateBuildingCostForLevel(
                  buildingId,
                  buildingLevel,
                );
                const duration = calculateBuildingDurationForLevel(
                  buildingId,
                  buildingLevel,
                );

                return (
                  <TableRow
                    key={buildingLevel}
                    {...(buildingLevel === level && {
                      className: 'bg-muted',
                    })}
                  >
                    <TableHeaderCell>{buildingLevel}</TableHeaderCell>
                    <TableCell>
                      <ul className="mx-auto grid w-fit grid-cols-[auto_auto] gap-x-1.5 gap-y-1 lg:flex">
                        {resources.map((resource, resourceIndex) => (
                          <InlineValue
                            icon={resource}
                            key={resource}
                          >
                            {formatNumber(cost[resourceIndex])}
                          </InlineValue>
                        ))}
                      </ul>
                    </TableCell>
                    <TableCell>
                      {formatTime(duration * buildingDurationModifier)}
                    </TableCell>
                    <TableCell>
                      {formatNumber(
                        calculateTotalPopulationForLevel(
                          buildingId,
                          buildingLevel,
                        ),
                      )}
                    </TableCell>
                    <TableCell>
                      {formatNumber(
                        calculateTotalCulturePointsForLevel(
                          buildingId,
                          buildingLevel,
                        ),
                      )}
                    </TableCell>
                    {calculateBuildingBenefits(
                      building,
                      buildingLevel,
                      tribe,
                    ).map((effect) => (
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
