import { describe, expect, test } from 'vitest';
import {
  allocateHeroAttributePoints,
  getHeroAllocationStats,
} from '../hero-attribute-points';

const minimum = {
  attackPower: 0,
  resourceProduction: 0,
  attackBonus: 0,
  defenceBonus: 0,
};

describe(allocateHeroAttributePoints, () => {
  test('repeated drag events cannot spend more than the available budget', () => {
    let attributes = minimum;

    for (const value of [2, 3, 50, 100, 100]) {
      attributes = allocateHeroAttributePoints(
        attributes,
        minimum,
        4,
        'attackPower',
        value,
      );
    }

    expect(attributes.attackPower).toBe(4);
    expect(
      allocateHeroAttributePoints(attributes, minimum, 4, 'attackBonus', 100),
    ).toEqual(attributes);
  });

  test('decreasing an allocation makes its points available to another attribute', () => {
    const attributes = { ...minimum, attackPower: 4 };

    const reduced = allocateHeroAttributePoints(
      attributes,
      minimum,
      4,
      'attackPower',
      2,
    );

    expect(
      allocateHeroAttributePoints(reduced, minimum, 4, 'attackBonus', 100),
    ).toEqual({ ...minimum, attackPower: 2, attackBonus: 2 });
  });

  test('respects saved allocations and the per-attribute cap', () => {
    const saved = { ...minimum, attackPower: 10 };

    expect(
      allocateHeroAttributePoints(saved, saved, 200, 'attackPower', 0),
    ).toEqual(saved);
    expect(
      allocateHeroAttributePoints(saved, saved, 200, 'attackPower', 200)
        .attackPower,
    ).toBe(100);
  });
});

describe(getHeroAllocationStats, () => {
  test('keeps equipped strength and rounds power before calculating gains', () => {
    const stats = getHeroAllocationStats({
      tribe: 'romans',
      savedStrength: 450,
      saved: { ...minimum, attackPower: 2, resourceProduction: 1 },
      allocation: {
        attackPower: 3,
        attackBonus: 10,
        defenceBonus: 5,
        resourceProduction: 3,
      },
      gameWorldSpeed: 4,
    });
    expect(stats).toEqual({
      strength: { value: 450, gain: 100 },
      attack: { value: 450, gain: 111 },
      defence: { value: 450, gain: 106 },
      attackBonus: { value: 0, gain: 2 },
      defenceBonus: { value: 0, gain: 1 },
      sharedProduction: { value: 36, gain: 72 },
      focusedProduction: { value: 120, gain: 240 },
    });
  });

  test('uses Egyptian rates and clears gains on reset', () => {
    const options = {
      tribe: 'egyptians',
      savedStrength: 80,
      saved: minimum,
      gameWorldSpeed: 2,
    } as const;
    const stats = getHeroAllocationStats({
      ...options,
      allocation: { ...minimum, attackPower: 1, resourceProduction: 1 },
    });
    expect(stats.strength.gain).toBe(80);
    expect(stats.sharedProduction.gain).toBe(24);
    expect(stats.focusedProduction.gain).toBe(80);

    const reset = getHeroAllocationStats({ ...options, allocation: minimum });
    for (const { gain } of Object.values(reset)) {
      expect(gain).toBe(0);
    }
  });
});
