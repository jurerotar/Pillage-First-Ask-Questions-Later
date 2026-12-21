import { getHeroInitialStrength } from '@pillage-first/game-assets/utils/hero';
import type { Hero } from '@pillage-first/types/models/hero';
import type { Tribe } from '@pillage-first/types/models/tribe';
import { getHeroCombatMultiplier } from '@pillage-first/utils/game/combat';

type Attributes = Hero['selectableAttributes'];

export const allocateHeroAttributePoints = (
  attributes: Attributes,
  minimumAttributes: Attributes,
  availablePoints: number,
  key: keyof Attributes,
  value: number,
): Attributes => {
  let otherSpentPoints = -attributes[key];

  for (const points of Object.values(attributes)) {
    otherSpentPoints += points;
  }

  const maximum = Math.min(100, availablePoints - otherSpentPoints);
  const nextValue = Math.max(minimumAttributes[key], Math.min(maximum, value));

  return nextValue === attributes[key]
    ? attributes
    : { ...attributes, [key]: nextValue };
};

const stat = (value: number, projected: number) => ({
  value,
  gain: projected - value,
});

export const getHeroAllocationStats = ({
  tribe,
  savedStrength,
  saved,
  allocation,
  gameWorldSpeed,
}: {
  tribe: Tribe;
  savedStrength: number;
  saved: Attributes;
  allocation: Attributes;
  gameWorldSpeed: number;
}) => {
  const projectedStrength =
    savedStrength +
    (allocation.attackPower - saved.attackPower) *
      getHeroInitialStrength(tribe);

  // Each bonus point adds two tenths of a percent.
  const power = (key: 'attackBonus' | 'defenceBonus') => {
    return stat(
      Math.round(savedStrength * getHeroCombatMultiplier(saved[key] * 2)),
      Math.round(
        projectedStrength * getHeroCombatMultiplier(allocation[key] * 2),
      ),
    );
  };

  const production = (rate: number) => {
    return stat(
      saved.resourceProduction * rate * gameWorldSpeed,
      allocation.resourceProduction * rate * gameWorldSpeed,
    );
  };

  const isEgyptian = tribe === 'egyptians';

  return {
    strength: stat(savedStrength, projectedStrength),
    attack: power('attackBonus'),
    defence: power('defenceBonus'),
    attackBonus: stat(saved.attackBonus / 5, allocation.attackBonus / 5),
    defenceBonus: stat(saved.defenceBonus / 5, allocation.defenceBonus / 5),
    sharedProduction: production(isEgyptian ? 12 : 9),
    focusedProduction: production(isEgyptian ? 40 : 30),
  };
};
