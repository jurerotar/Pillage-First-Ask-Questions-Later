import type { CalculatedCumulativeEffect } from '@pillage-first/game-assets/utils/buildings';
import { formatPercentage } from '@pillage-first/utils/format';
import { increasingPercentageBuildingEffects } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/constants/building-benefits';
import type { IntlFormatters } from 'app/hooks/use-intl';

export const formatBuildingEffectValue = (
  intl: Pick<IntlFormatters, 'formatNumber' | 'percentage'>,
  effect: CalculatedCumulativeEffect,
  value: number,
  serverEffectValue = 1,
) => {
  if (effect.type === 'base') {
    return intl.formatNumber(Math.abs(value * serverEffectValue));
  }

  if (effect.effectId === 'defenceBonus') {
    return intl.percentage.format(value - 1);
  }

  return formatPercentage(
    Math.abs(value),
    increasingPercentageBuildingEffects.has(effect.effectId),
  );
};
