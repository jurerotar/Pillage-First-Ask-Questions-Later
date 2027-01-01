import { z } from 'zod';
import type { Resource } from '@pillage-first/types/models/resource';
import {
  type ResourceFieldComposition,
  resourceFieldCompositionSchema,
} from '@pillage-first/types/models/resource-field-composition';

export type OasisBonus =
  | `25-${Resource}`
  | `50-${Resource}`
  | `25-${Exclude<Resource, 'wheat'>}-25-wheat`;

export const oasisBonuses: OasisBonus[] = [
  '25-wheat',
  '50-wheat',
  '25-wood',
  '25-wood-25-wheat',
  '50-wood',
  '25-clay',
  '25-clay-25-wheat',
  '50-clay',
  '25-iron',
  '25-iron-25-wheat',
  '50-iron',
];

export const splitOasisBonus = (oasisBonus: OasisBonus) => {
  return oasisBonus.split('-') as
    | [string, Resource, string, Resource]
    | [string, Resource];
};

export const NO_OASIS_BONUS_KEY = 'no-oasis-bonus';

export const parseOasisBonus = (
  oasisBonus: OasisBonus | typeof NO_OASIS_BONUS_KEY,
): Array<{ bonus: 25 | 50; resource: Resource }> => {
  if (oasisBonus === NO_OASIS_BONUS_KEY) {
    return [];
  }

  const [firstBonus, firstResource, secondBonus, secondResource] =
    splitOasisBonus(oasisBonus);

  const bonuses = [
    {
      bonus: Number.parseInt(firstBonus, 10) as 25 | 50,
      resource: firstResource,
    },
  ];

  if (secondBonus && secondResource) {
    bonuses.push({
      bonus: Number.parseInt(secondBonus, 10) as 25 | 50,
      resource: secondResource,
    });
  }

  return bonuses;
};

export const bonusSetSchema = z
  .enum(oasisBonuses)
  .or(z.literal(NO_OASIS_BONUS_KEY));

export const extendedRFCSchema = resourceFieldCompositionSchema.or(
  z.literal('any-cropper'),
);

const resourceFieldCompositions: ResourceFieldComposition[] = [
  '4446',
  '5436',
  '5346',
  '4536',
  '3546',
  '4356',
  '3456',
  '4437',
  '4347',
  '3447',
  '3339',
  '11115',
  '00018',
];

export const RFCFieldValues = [
  'any-cropper',
  ...resourceFieldCompositions,
] as const;
