import { expect, test } from 'vitest';
import { resolveAnimalCapture } from '../animal-capture';

const animals = [
  { unit: 'RAT', amount: 10 },
  { unit: 'SPIDER', amount: 1 },
  { unit: 'WOLF', amount: 5 },
] as const;

test('uses the available cages in unit order when the first pass is incomplete', () => {
  expect(resolveAnimalCapture(animals, 2)).toEqual({
    animals: { RAT: 1, SPIDER: 1 },
    remaining: 0,
    cleared: false,
  });
});

test('skips exhausted species and starts each pass at the first available kind', () => {
  expect(resolveAnimalCapture(animals, 6)).toEqual({
    animals: { RAT: 3, SPIDER: 1, WOLF: 2 },
    remaining: 0,
    cleared: false,
  });
});

test('redistributes cages when only one kind remains', () => {
  expect(resolveAnimalCapture(animals, 14)).toEqual({
    animals: { RAT: 8, SPIDER: 1, WOLF: 5 },
    remaining: 0,
    cleared: false,
  });
});

test('clears the oasis when the last cage captures the last animal', () => {
  expect(resolveAnimalCapture(animals, 16)).toEqual({
    animals: { RAT: 10, SPIDER: 1, WOLF: 5 },
    remaining: 0,
    cleared: true,
  });
});

test('keeps unused cages after capturing every animal', () => {
  expect(resolveAnimalCapture(animals, 20)).toEqual({
    animals: { RAT: 10, SPIDER: 1, WOLF: 5 },
    remaining: 4,
    cleared: true,
  });
});

test('leaves cages unused at an empty oasis', () => {
  expect(resolveAnimalCapture([], 5)).toEqual({
    animals: {},
    remaining: 5,
    cleared: true,
  });
});

test('skips empty groups without consuming a cage', () => {
  const result = resolveAnimalCapture(
    [
      { unit: 'RAT', amount: 0 },
      { unit: 'SPIDER', amount: 2 },
    ],
    1,
  );

  expect(result).toEqual({
    animals: { SPIDER: 1 },
    remaining: 0,
    cleared: false,
  });
});

test('captures nothing without cages', () => {
  expect(resolveAnimalCapture(animals, 0)).toEqual({
    animals: {},
    remaining: 0,
    cleared: false,
  });
});
