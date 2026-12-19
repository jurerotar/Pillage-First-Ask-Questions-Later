import type { CalculatedCumulativeEffect } from '@pillage-first/game-assets/utils/buildings';

export const combineDefenceEffects = (
  effects: CalculatedCumulativeEffect[],
): CalculatedCumulativeEffect[] => {
  if (
    !effects.every(
      ({ effectId }) =>
        effectId === 'infantryDefence' || effectId === 'cavalryDefence',
    )
  ) {
    return effects;
  }

  const base = effects.find(({ type }) => type === 'base');
  const bonus = effects.find(({ type }) => type === 'bonus');
  const combined: CalculatedCumulativeEffect[] = [];

  if (base) {
    combined.push({ ...base, effectId: 'defence' });
  }
  if (bonus) {
    combined.push({ ...bonus, effectId: 'defenceBonus' });
  }

  return combined;
};
