import type { Resource } from '@pillage-first/types/models/resource';
import type { NatureUnitId } from '@pillage-first/types/models/unit';

export const oasisTroopCombinations = new Map<
  Resource,
  [unitId: NatureUnitId, min: number, max: number][]
>([
  [
    'wood',
    [
      ['WILD_BOAR', 6, 11],
      ['WOLF', 4, 7],
      ['BEAR', 3, 5],
    ],
  ],
  [
    'clay',
    [
      ['RAT', 6, 12],
      ['SPIDER', 5, 10],
      ['WILD_BOAR', 4, 7],
    ],
  ],
  [
    'iron',
    [
      ['RAT', 8, 16],
      ['SPIDER', 6, 12],
      ['BAT', 5, 10],
    ],
  ],
  [
    'wheat',
    [
      ['RAT', 10, 20],
      ['SERPENT', 9, 18],
      ['TIGER', 6, 11],
      ['CROCODILE', 5, 9],
      ['ELEPHANT', 0, 2],
    ],
  ],
]);
