import type { Resource } from '@pillage-first/types/models/resource';
import type { NatureUnitId } from '@pillage-first/types/models/unit';

type OasisTroop = readonly [
  unitId: NatureUnitId,
  min: number,
  max: number,
  spawnChance: number,
];

const elephant: OasisTroop = ['ELEPHANT', 1, 2, 0.05];

export const oasisTroopCombinations = new Map<Resource, OasisTroop[]>([
  [
    'wood',
    [['WILD_BOAR', 6, 11, 1], ['WOLF', 4, 7, 1], ['BEAR', 3, 5, 1], elephant],
  ],
  [
    'clay',
    [['RAT', 6, 12, 1], ['SPIDER', 5, 10, 1], ['WILD_BOAR', 4, 7, 1], elephant],
  ],
  [
    'iron',
    [['RAT', 8, 16, 1], ['SPIDER', 6, 12, 1], ['BAT', 5, 10, 1], elephant],
  ],
  [
    'wheat',
    [
      ['RAT', 10, 20, 1],
      ['SERPENT', 9, 18, 1],
      ['TIGER', 6, 11, 1],
      ['CROCODILE', 5, 9, 1],
      elephant,
    ],
  ],
]);
