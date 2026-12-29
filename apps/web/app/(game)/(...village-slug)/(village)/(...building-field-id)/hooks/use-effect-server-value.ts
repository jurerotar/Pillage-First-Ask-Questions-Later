import type { Effect } from '@pillage-first/types/models/effect';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useEffects } from 'app/(game)/(...village-slug)/hooks/use-effects';

const effectsThatNeedServerValueModificationInDisplay = new Set<Effect['id']>([
  'woodProduction',
  'clayProduction',
  'ironProduction',
  'wheatProduction',
]);

export const useEffectServerValue = (effectId: Effect['id']) => {
  const { currentVillage } = useCurrentVillage();
  const { effects } = useEffects(currentVillage.tileId);

  const serverEffect = effects.find(
    ({ id, scope }) => id === effectId && scope === 'server',
  );

  return {
    hasEffect:
      !!serverEffect &&
      effectsThatNeedServerValueModificationInDisplay.has(effectId),
    serverEffectValue: serverEffect?.value ?? 1,
  };
};
