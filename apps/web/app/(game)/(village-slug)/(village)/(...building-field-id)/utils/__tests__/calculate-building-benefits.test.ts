import { describe, expect, test } from 'vitest';
import { getBuildingDefinition } from '@pillage-first/game-assets/utils/buildings';
import { calculateBuildingBenefits } from '../calculate-building-benefits';
import { formatBuildingEffectValue } from '../format-building-effect-value';

describe(calculateBuildingBenefits, () => {
  test('shows the current and next levels of a Roman City Wall', () => {
    const wall = getBuildingDefinition('ROMAN_WALL');
    const [defence, bonus] = calculateBuildingBenefits(wall, 10, 'romans');

    expect(defence).toMatchObject({
      effectId: 'defence',
      currentLevelValue: 100,
      nextLevelValue: 110,
    });
    expect(bonus).toMatchObject({
      effectId: 'defenceBonus',
      currentLevelValue: 1.344,
      nextLevelValue: 1.384,
    });
  });

  test('preserves the fractional defence bonus of a level one Palisade', () => {
    const wall = getBuildingDefinition('GAUL_WALL');
    const [, bonus] = calculateBuildingBenefits(wall, 1, 'gauls');
    const intl = {
      formatNumber: String,
      percentage: new Intl.NumberFormat('en-US', {
        style: 'percent',
        maximumFractionDigits: 1,
      }),
    };

    expect(
      formatBuildingEffectValue(intl, bonus, bonus.currentLevelValue),
    ).toBe('2.5%');
  });

  test('stops at the maximum wall level', () => {
    const wall = getBuildingDefinition('ROMAN_WALL');
    const [defence, bonus] = calculateBuildingBenefits(
      wall,
      wall.maxLevel,
      'romans',
    );

    expect(defence.nextLevelValue).toBe(200);
    expect(bonus.nextLevelValue).toBe(1.806);
  });

  test('shows Residence defence alongside its training duration', () => {
    const residence = getBuildingDefinition('RESIDENCE');
    const benefits = calculateBuildingBenefits(residence, 10, 'romans');

    expect(benefits).toContainEqual(
      expect.objectContaining({ effectId: 'residenceTrainingDuration' }),
    );
    expect(benefits).toContainEqual(
      expect.objectContaining({
        effectId: 'defence',
        type: 'base',
        currentLevelValue: 200,
        nextLevelValue: 242,
      }),
    );
  });

  test('caps Residence defence at level 20', () => {
    const residence = getBuildingDefinition('RESIDENCE');
    const benefits = calculateBuildingBenefits(
      residence,
      residence.maxLevel,
      'gauls',
    );

    expect(benefits).toContainEqual(
      expect.objectContaining({
        effectId: 'defence',
        currentLevelValue: 800,
        nextLevelValue: 800,
      }),
    );
  });
});
