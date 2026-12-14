import { describe, expect, test } from 'vitest';
import { emptyResources, splitResourcesEvenly } from '../resources';

describe(splitResourcesEvenly, () => {
  const stock = { wood: 5000, clay: 3000, iron: 2000, wheat: 8000 };

  test('splits capacity equally when all resources are plentiful', () => {
    expect(splitResourcesEvenly(stock, 4000)).toEqual({
      wood: 1000,
      clay: 1000,
      iron: 1000,
      wheat: 1000,
    });
  });

  test('redistributes the unused share of a scarce resource', () => {
    expect(splitResourcesEvenly({ ...stock, wood: 100 }, 4000)).toEqual({
      wood: 100,
      clay: 1300,
      iron: 1300,
      wheat: 1300,
    });
  });

  test('allocates the last whole unit after multiple shortages', () => {
    const available = { wood: 20, clay: 0, iron: 20, wheat: 1.8 };
    expect(splitResourcesEvenly(available, 8)).toEqual({
      wood: 4,
      clay: 0,
      iron: 3,
      wheat: 1,
    });
  });

  test('uses only available stock when capacity exceeds supply', () => {
    expect(splitResourcesEvenly(stock, 20000)).toEqual(stock);
  });

  test('selects nothing when no merchants are available', () => {
    expect(splitResourcesEvenly(stock, 0)).toEqual(emptyResources);
  });
});
