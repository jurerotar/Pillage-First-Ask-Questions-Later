import { use } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type CalculatedCumulativeEffect,
  getBuildingDataForLevel,
} from '@pillage-first/game-assets/utils/buildings';
import { BuildingCardContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/components/building-card/building-card';
import { buildingEffectUnits } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/constants/building-benefits';
import { BuildingFieldContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import { calculateBuildingBenefits } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/utils/calculate-building-benefits';
import { formatBuildingEffectValue } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/utils/format-building-effect-value';
import { useTribe } from 'app/(game)/(...village-slug)/hooks/use-tribe';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { useIntl } from 'app/hooks/use-intl';

type BuildingBenefitProps = {
  effect: CalculatedCumulativeEffect;
  isMaxLevel: boolean;
};

const BuildingBenefit = ({ effect, isMaxLevel }: BuildingBenefitProps) => {
  const intl = useIntl();
  const { serverEffectValueByEffectId } = use(BuildingFieldContext);
  const serverEffectValue = serverEffectValueByEffectId.get(effect.effectId);

  return (
    <span
      key={effect.effectId}
      className="flex gap-2"
    >
      <Icon
        type={effect.effectId}
        className="size-6"
        {...(!isMaxLevel && {
          subIcon: effect.areEffectValuesRising
            ? 'positiveChange'
            : 'negativeChange',
        })}
      />
      <span>
        {!isMaxLevel && effect.currentLevelValue !== effect.nextLevelValue && (
          <span>
            {formatBuildingEffectValue(
              intl,
              effect,
              effect.currentLevelValue,
              serverEffectValue,
            )}
            <span className="mx-0.5">&rarr;</span>
          </span>
        )}
        <span>
          {formatBuildingEffectValue(
            intl,
            effect,
            isMaxLevel ? effect.currentLevelValue : effect.nextLevelValue,
            serverEffectValue,
          )}
        </span>
        {effect.type === 'base' && buildingEffectUnits.get(effect.effectId)}
      </span>
    </span>
  );
};

export const BuildingBenefits = () => {
  const { t } = useTranslation();
  const { building, buildingId } = use(BuildingCardContext);
  const tribe = useTribe();
  const { actualLevel, virtualLevel, doesBuildingExist } =
    use(BuildingFieldContext);

  const {
    isMaxLevel,
    population,
    nextLevelPopulation,
    culturePoints,
    nextLevelCulturePoints,
  } = getBuildingDataForLevel(buildingId, virtualLevel);

  const effectsToShow = calculateBuildingBenefits(building, actualLevel, tribe);

  return (
    <section className="flex flex-col gap-2 justify-center">
      <Text as="h3">
        {isMaxLevel
          ? t('Benefits')
          : t('Benefits at level {{level}}', {
              level: doesBuildingExist ? actualLevel + 1 : 1,
            })}
      </Text>
      <div className="flex flex-wrap gap-2">
        <span className="flex gap-2">
          <Icon
            type="population"
            className="size-6"
            {...(!isMaxLevel && {
              subIcon: 'positiveChange',
            })}
          />
          <span>
            <span>{population}</span>
            {!isMaxLevel && population !== nextLevelPopulation && (
              <span>
                <span className="mx-0.5">&rarr;</span>
                <span>{nextLevelPopulation}</span>
              </span>
            )}
          </span>
        </span>
        <span className="flex gap-2">
          <Icon
            type="culturePoints"
            className="size-6"
            {...(!isMaxLevel && {
              subIcon: 'positiveChange',
            })}
          />
          <span>
            <span>{culturePoints}</span>
            {!isMaxLevel && culturePoints !== nextLevelCulturePoints && (
              <span>
                <span className="mx-0.5">&rarr;</span>
                <span>{nextLevelCulturePoints}</span>
              </span>
            )}
            <span>{t('/day')}</span>
          </span>
        </span>
        {effectsToShow.map((effect) => (
          <BuildingBenefit
            key={effect.effectId}
            effect={effect}
            isMaxLevel={isMaxLevel}
          />
        ))}
      </div>
    </section>
  );
};
