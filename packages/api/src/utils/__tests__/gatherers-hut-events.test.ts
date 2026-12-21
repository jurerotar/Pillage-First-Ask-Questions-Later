import { expect, test } from 'vitest';
import {
  calculateGatherersHutPartySize,
  GATHERERS_HUT_RESOURCES_PER_UNIT,
} from '@pillage-first/game-assets/utils/gatherers-hut';

test('party size follows the gatherers hut growth curve', () => {
  expect(GATHERERS_HUT_RESOURCES_PER_UNIT).toBe(4);

  const targetPartySizes = [
    14, 17, 19, 23, 27, 32, 38, 46, 55, 67, 81, 98, 120, 147, 180, 220, 271,
    334, 412, 508,
  ];

  const generatedPartySizes = Array.from({ length: 20 }, (_, index) =>
    calculateGatherersHutPartySize(index + 1),
  );

  expect(generatedPartySizes[0]).toBe(targetPartySizes[0]);

  expect(generatedPartySizes.at(-1)).toBe(targetPartySizes.at(-1));

  expect(
    generatedPartySizes.every((partySize, index) => {
      return Math.abs(partySize - targetPartySizes[index]) <= 1;
    }),
  ).toBe(true);
});
