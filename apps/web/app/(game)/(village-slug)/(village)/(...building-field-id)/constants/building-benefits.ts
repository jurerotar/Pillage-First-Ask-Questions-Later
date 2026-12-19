import type { Effect } from '@pillage-first/types/models/effect';

export const increasingPercentageBuildingEffects = new Set<Effect['id']>([
  'attack',
  'buildingDurability',
  'merchantCapacity',
  'unitSpeedAfter20Fields',
  'woodProduction',
  'clayProduction',
  'ironProduction',
  'wheatProduction',
  'defenceBonus',
]);

export const buildingEffectUnits = new Map<Effect['id'], string>([
  ['woodProduction', '/h'],
  ['clayProduction', '/h'],
  ['ironProduction', '/h'],
  ['wheatProduction', '/h'],
]);
