import type { CalculatedCumulativeEffect } from '@pillage-first/game-assets/utils/buildings';
import { formatPercentage } from '@pillage-first/utils/format';
import { increasingPercentageBuildingEffects } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/constants/building-benefits';

export const formatBuildingEffectValue = (
  formatNumber: (value: number) => string,
  effect: CalculatedCumulativeEffect,
  value: number,
  serverEffectValue = 1,
) => {
  if (effect.type === 'base') {
    return formatNumber(Math.abs(value * serverEffectValue));
  }

  return formatPercentage(
    Math.abs(value),
    increasingPercentageBuildingEffects.has(effect.effectId),
  );
};
