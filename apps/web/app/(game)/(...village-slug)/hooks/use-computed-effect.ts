import { useQuery } from '@tanstack/react-query';
import type { EffectId } from '@pillage-first/types/models/effect';
import {
  type ComputedEffectReturn,
  calculateComputedEffect,
  type WheatProductionEffectReturn,
} from '@pillage-first/utils/game/calculate-computed-effect';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useEffects } from 'app/(game)/(...village-slug)/hooks/use-effects';

const computedEffectCacheKey = 'computed-effect';

export function useComputedEffect(
  effectId: Exclude<
    EffectId,
    'wheatProduction' | 'woodProduction' | 'clayProduction' | 'ironProduction'
  >,
): ComputedEffectReturn;
export function useComputedEffect(
  effectId:
    | 'wheatProduction'
    | 'woodProduction'
    | 'clayProduction'
    | 'ironProduction',
): WheatProductionEffectReturn;

// The idea behind this hook is to give you a computed effect value based on currentVillage effects & global effects
export function useComputedEffect(
  effectId: EffectId,
): ComputedEffectReturn | WheatProductionEffectReturn {
  const { currentVillage } = useCurrentVillage();
  const { effects } = useEffects(currentVillage.tileId);

  const fetcher = () => {
    return calculateComputedEffect(effectId, effects, currentVillage.tileId);
  };

  const { data: computedEffect } = useQuery({
    queryKey: [
      computedEffectCacheKey,
      effectId,
      currentVillage.tileId,
      effects,
    ],
    queryFn: fetcher,
    initialData: fetcher,
    staleTime: Number.POSITIVE_INFINITY,
  });

  return computedEffect;
}
