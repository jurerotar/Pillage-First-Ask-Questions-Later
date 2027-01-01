import type {
  Effect,
  ResourceProductionEffectId,
  VillageBuildingEffect,
} from '@pillage-first/types/models/effect';
import {
  calculateComputedEffect,
  getEffectBreakdown,
} from '@pillage-first/utils/game/calculate-computed-effect';
import {
  isAdditiveBonusEffect,
  isMultiplicativeBonusEffect,
} from '@pillage-first/utils/guards/effect';
import { groupProductionEffects } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/resource-production/utils/group-production-effects';
import {
  applyUnitWheatConsumptionModifierToTroopEffects,
  sumNegativeBaseEffectsAsConsumption,
  sumTroopConsumptionEffects,
} from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/resource-production/utils/wheat-consumption';

const applyServerModifierToBaseEffects = <T extends Effect>(
  effects: T[],
  serverEffectValue: number,
  shouldScaleNegativeValues = true,
): T[] => {
  return effects.map((effect) => ({
    ...effect,
    value:
      shouldScaleNegativeValues || effect.value > 0
        ? effect.value * serverEffectValue
        : effect.value,
  }));
};

const boostBonusEffects = <T extends Effect>(
  effects: T[],
  boosterValue: number,
): T[] => {
  return effects.map((effect) => ({
    ...effect,
    value: 1 + (effect.value - 1) * boosterValue,
  }));
};

const sumBaseEffects = (...effectGroups: Effect[][]): number => {
  let total = 0;

  for (const effects of effectGroups) {
    for (const { value } of effects) {
      total += value;
    }
  }

  return total;
};

const getAbsoluteBonusValue = (baseValue: number, deltas: number[]): number => {
  if (baseValue <= 0) {
    return 0;
  }

  let total = 0;

  for (const delta of deltas) {
    total += Math.trunc(baseValue * delta);
  }

  return total;
};

const getProductionBonusDelta = (
  bonusValue: number,
  bonusBoosterValue: number,
): number => {
  if (bonusValue <= 1) {
    return 0;
  }

  return (bonusValue - 1) * bonusBoosterValue;
};

const hasAnyEffects = (...effectGroups: Effect[][]): boolean => {
  for (const effects of effectGroups) {
    if (effects.length > 0) {
      return true;
    }
  }

  return false;
};

const sumBonusEffects = (effects: Effect[]): number => {
  let total = 1;

  for (const effect of effects) {
    if (isAdditiveBonusEffect(effect)) {
      total += effect.value - 1;
      continue;
    }

    if (isMultiplicativeBonusEffect(effect)) {
      total *= effect.value;
    }
  }

  return total;
};

const getBonusBoosterValue = (bonusBoosterEffects: Effect[]): number => {
  let total = 1;

  for (const effect of bonusBoosterEffects) {
    total *= effect.value;
  }

  return total;
};

export const calculateProductionBreakdown = (
  effects: Effect[],
  effectId: ResourceProductionEffectId,
  tileId: number,
) => {
  const computedProductionEffect = calculateComputedEffect(
    effectId,
    effects,
    tileId,
  );

  const groupedEffects = groupProductionEffects(effects, effectId);
  const { serverEffectValue } = groupedEffects;

  const {
    base: buildingBaseEffects,
    bonus: buildingBonusEffects,
    bonusBooster: buildingBonusBoosterEffects,
  } = groupedEffects.building;
  const {
    base: heroBaseEffects,
    bonus: heroBonusEffects,
    bonusBooster: heroBonusBoosterEffects,
  } = groupedEffects.hero;
  const {
    base: artifactBaseEffects,
    bonus: artifactBonusEffects,
    bonusBooster: artifactBonusBoosterEffects,
  } = groupedEffects.artifact;
  const {
    base: oasisBaseEffects,
    bonus: oasisBonusEffects,
    bonusBooster: oasisBonusBoosterEffects,
  } = groupedEffects.oasis;
  const { base: troopBaseEffects } = groupedEffects.troop;

  const summedBuildingBonusEffectValue = sumBonusEffects(buildingBonusEffects);
  const summedBuildingBonusBoosterEffectValue = getBonusBoosterValue(
    buildingBonusBoosterEffects,
  );

  const summedHeroBonusEffectValue = sumBonusEffects(heroBonusEffects);
  const summedHeroBonusBoosterEffectValue = getBonusBoosterValue(
    heroBonusBoosterEffects,
  );

  const summedArtifactBonusEffectValue = sumBonusEffects(artifactBonusEffects);
  const summedArtifactBonusBoosterEffectValue = getBonusBoosterValue(
    artifactBonusBoosterEffects,
  );

  const summedOasisBonusEffectValue = sumBonusEffects(oasisBonusEffects);
  const summedOasisBonusBoosterEffectValue = getBonusBoosterValue(
    oasisBonusBoosterEffects,
  );

  const boostedBuildingBonusEffects: VillageBuildingEffect[] =
    boostBonusEffects(
      buildingBonusEffects,
      summedBuildingBonusBoosterEffectValue,
    );

  const boostedOasisBonusEffects = boostBonusEffects(
    oasisBonusEffects,
    summedOasisBonusBoosterEffectValue,
  );

  const boostedArtifactBonusEffects = boostBonusEffects(
    artifactBonusEffects,
    summedArtifactBonusBoosterEffectValue,
  );

  const boostedHeroBonusEffects = boostBonusEffects(
    heroBonusEffects,
    summedHeroBonusBoosterEffectValue,
  );

  const baseBuildingEffectsWithServerModifier =
    applyServerModifierToBaseEffects(
      buildingBaseEffects,
      serverEffectValue,
      false,
    );

  const baseOasisEffectsWithServerModifier = applyServerModifierToBaseEffects(
    oasisBaseEffects,
    serverEffectValue,
  );

  const baseArtifactsEffectsWithServerModifier =
    applyServerModifierToBaseEffects(artifactBaseEffects, serverEffectValue);

  const baseHeroEffectsWithServerModifier = applyServerModifierToBaseEffects(
    heroBaseEffects,
    serverEffectValue,
  );

  const productionBonusDeltas = [
    getProductionBonusDelta(
      summedBuildingBonusEffectValue,
      summedBuildingBonusBoosterEffectValue,
    ),
    getProductionBonusDelta(
      summedHeroBonusEffectValue,
      summedHeroBonusBoosterEffectValue,
    ),
    getProductionBonusDelta(
      summedArtifactBonusEffectValue,
      summedArtifactBonusBoosterEffectValue,
    ),
    getProductionBonusDelta(
      summedOasisBonusEffectValue,
      summedOasisBonusBoosterEffectValue,
    ),
  ];

  const absoluteBonusBuildingEffectValues =
    baseBuildingEffectsWithServerModifier.map(({ value }) => {
      return getAbsoluteBonusValue(value, productionBonusDeltas);
    });

  const unitWheatConsumptionModifier =
    effectId === 'wheatProduction'
      ? getEffectBreakdown('unitWheatConsumption', effects, tileId)
          .combinedBonusEffectValue
      : 1;

  const baseTroopEffectsWithConsumptionModifier =
    applyUnitWheatConsumptionModifierToTroopEffects(
      troopBaseEffects,
      unitWheatConsumptionModifier,
    );

  const summedBaseEffects = sumBaseEffects(
    baseBuildingEffectsWithServerModifier,
    baseOasisEffectsWithServerModifier,
    baseArtifactsEffectsWithServerModifier,
    baseHeroEffectsWithServerModifier,
    baseTroopEffectsWithConsumptionModifier,
  );
  const { total } = computedProductionEffect;
  const summedAbsoluteBonusEffects = total - summedBaseEffects;

  const hasBonuses = hasAnyEffects(
    buildingBonusEffects,
    heroBonusEffects,
    artifactBonusEffects,
    oasisBonusEffects,
  );

  const hasBaseProduction = hasAnyEffects(
    buildingBaseEffects,
    heroBaseEffects,
    artifactBaseEffects,
    oasisBaseEffects,
    troopBaseEffects,
  );

  const populationConsumption = sumNegativeBaseEffectsAsConsumption(
    baseBuildingEffectsWithServerModifier,
  );
  const troopConsumption = sumTroopConsumptionEffects(
    baseTroopEffectsWithConsumptionModifier,
  );

  return {
    bonuses: {
      hasBonuses,
      boostedHeroBonusEffects,
      boostedArtifactBonusEffects,
      boostedOasisBonusEffects,
      boostedBuildingBonusEffects,
    },
    production: {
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
    },
    consumption: {
      populationConsumption,
      troopConsumption,
      unitWheatConsumptionModifier,
    },
  };
};

export type ProductionBreakdown = ReturnType<
  typeof calculateProductionBreakdown
>;
