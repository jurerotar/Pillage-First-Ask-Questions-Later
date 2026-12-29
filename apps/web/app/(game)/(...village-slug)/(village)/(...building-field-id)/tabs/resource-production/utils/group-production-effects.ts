import type {
  Effect,
  ResourceProductionEffectId,
  VillageBuildingEffect,
} from '@pillage-first/types/models/effect';
import {
  isArtifactEffect,
  isBuildingEffect,
  isHeroEffect,
  isOasisEffect,
  isServerEffect,
} from '@pillage-first/utils/guards/effect';

type EffectBucket<T extends Effect = Effect> = {
  base: T[];
  bonus: T[];
  bonusBooster: T[];
};

type GroupedProductionEffects = {
  serverEffectValue: number;
  building: EffectBucket<VillageBuildingEffect>;
  hero: EffectBucket;
  artifact: EffectBucket;
  oasis: EffectBucket;
  troop: EffectBucket;
};

const createEffectBucket = <T extends Effect>(): EffectBucket<T> => ({
  base: [],
  bonus: [],
  bonusBooster: [],
});

const addEffectToBucket = <T extends Effect>(
  bucket: EffectBucket<T>,
  effect: T,
) => {
  switch (effect.type) {
    case 'base': {
      bucket.base.push(effect);
      break;
    }
    case 'bonus': {
      bucket.bonus.push(effect);
      break;
    }
    case 'bonus-booster': {
      bucket.bonusBooster.push(effect);
      break;
    }
  }
};

export const groupProductionEffects = (
  effects: Effect[],
  effectId: ResourceProductionEffectId,
): GroupedProductionEffects => {
  const groupedEffects: GroupedProductionEffects = {
    serverEffectValue: 1,
    building: createEffectBucket<VillageBuildingEffect>(),
    hero: createEffectBucket(),
    artifact: createEffectBucket(),
    oasis: createEffectBucket(),
    troop: createEffectBucket(),
  };

  for (const effect of effects) {
    if (effect.id !== effectId) {
      continue;
    }

    if (isServerEffect(effect)) {
      groupedEffects.serverEffectValue = effect.value;
      continue;
    }

    if (isBuildingEffect(effect)) {
      addEffectToBucket(groupedEffects.building, effect);
      continue;
    }

    if (isHeroEffect(effect)) {
      addEffectToBucket(groupedEffects.hero, effect);
      continue;
    }

    if (isArtifactEffect(effect)) {
      addEffectToBucket(groupedEffects.artifact, effect);
      continue;
    }

    if (isOasisEffect(effect)) {
      addEffectToBucket(groupedEffects.oasis, effect);
      continue;
    }

    if (effect.source === 'troops') {
      addEffectToBucket(groupedEffects.troop, effect);
    }
  }

  return groupedEffects;
};
