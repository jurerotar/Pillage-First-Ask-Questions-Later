import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import type { Troop } from '@pillage-first/types/models/troop';

export const isAnimalTroop = ({ unitId }: Pick<Troop, 'unitId'>) => {
  return getUnitDefinition(unitId).tribe === 'nature';
};
