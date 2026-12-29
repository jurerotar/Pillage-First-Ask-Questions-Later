import { clsx } from 'clsx';
import { use } from 'react';
import { useTranslation } from 'react-i18next';
import {
  calculateSmithyImprovedUnitValue,
  getUnitDefinition,
} from '@pillage-first/game-assets/utils/units';
import { UnitCardContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-card';
import { useUnitImprovementLevel } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/hooks/use-unit-improvement-level';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';

type UnitAttributes = Record<
  | 'attack'
  | 'infantryDefence'
  | 'cavalryDefence'
  | 'unitSpeed'
  | 'unitCarryCapacity'
  | 'unitWheatConsumption',
  number
>;

export const UnitAttributes = () => {
  const { unitId } = use(UnitCardContext);
  const { t } = useTranslation();
  const { unitLevel, unitVirtualLevel } = useUnitImprovementLevel(unitId);

  const unit = getUnitDefinition(unitId);

  const dynamicAttributes: Pick<
    UnitAttributes,
    'attack' | 'infantryDefence' | 'cavalryDefence'
  > = {
    attack: unit.attack,
    infantryDefence: unit.infantryDefence,
    cavalryDefence: unit.cavalryDefence,
  };

  const staticAttributes: Pick<
    UnitAttributes,
    'unitSpeed' | 'unitCarryCapacity' | 'unitWheatConsumption'
  > = {
    unitSpeed: unit.unitSpeed,
    unitCarryCapacity: unit.unitCarryCapacity,
    unitWheatConsumption: unit.unitWheatConsumption,
  };

  return (
    <section className="flex flex-col gap-2">
      <Text as="h3">
        {t('Attributes at level {{level}}', { level: unitLevel })}
      </Text>
      <div className="flex gap-2 items-center">
        <div className="flex gap-2 flex-wrap">
          {Object.entries(dynamicAttributes).map(([key, value]) => (
            <span
              key={key}
              className="inline-flex whitespace-nowrap gap-1 items-center"
            >
              <Icon
                className="size-5"
                type={key as keyof UnitAttributes}
              />
              <Text>
                <span
                  className={clsx(
                    unitLevel !== unitVirtualLevel && 'text-warning',
                  )}
                >
                  {calculateSmithyImprovedUnitValue({
                    baseValue: value,
                    level: unitVirtualLevel,
                    upkeep: unit.unitWheatConsumption,
                  }).toFixed(1)}
                </span>
              </Text>
            </span>
          ))}
          {Object.entries(staticAttributes).map(([key, value]) => (
            <span
              key={key}
              className="inline-flex whitespace-nowrap gap-1 items-center"
            >
              <Icon
                className="size-5"
                type={key as keyof UnitAttributes}
              />
              <Text>{value}</Text>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
};
