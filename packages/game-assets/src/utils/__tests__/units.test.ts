import { describe, expect, test } from 'vitest';
import {
  egyptianUnits,
  gaulUnits,
  hunUnits,
  natarianUnits,
  natureUnits,
  romanUnits,
  spartanUnits,
  teutonUnits,
} from '../../units';
import {
  calculateMaxUnits,
  calculateSmithyImprovedUnitValue,
  calculateUnitResearchCost,
  calculateUnitResearchDuration,
  calculateUnitUpgradeCostForLevel,
  calculateUnitUpgradeDurationForLevel,
  getSmithyUpgradeableUnitsByTribe,
  getUnitByTribeAndTier,
  getUnitDefinition,
  getUnitsByTribe,
  isSmithyUpgradeableUnit,
} from '../units';

describe('units', () => {
  const mockUnitId = 'PRAETORIAN';
  const mockUnit = romanUnits.find((u) => u.id === mockUnitId)!;

  test('getUnitData returns unit by id', () => {
    expect(getUnitDefinition(mockUnitId)).toStrictEqual(mockUnit);
  });

  test('getUnitsByTribe returns correct units for each tribe', () => {
    expect(getUnitsByTribe('romans')).toStrictEqual(romanUnits);
    expect(getUnitsByTribe('gauls')).toStrictEqual(gaulUnits);
    expect(getUnitsByTribe('huns')).toStrictEqual(hunUnits);
    expect(getUnitsByTribe('teutons')).toStrictEqual(teutonUnits);
    expect(getUnitsByTribe('egyptians')).toStrictEqual(egyptianUnits);
    expect(getUnitsByTribe('natars')).toStrictEqual(natarianUnits);
    expect(getUnitsByTribe('nature')).toStrictEqual(natureUnits);
    expect(getUnitsByTribe('spartans')).toStrictEqual(spartanUnits);
  });

  test('getUnitByTribeAndTier returns correct unit', () => {
    const unit = getUnitByTribeAndTier('romans', mockUnit.tier);

    expect(unit.tier).toBe(mockUnit.tier);
    expect(getUnitsByTribe('romans')).toContain(unit);
  });

  test('isSmithyUpgradeableUnit excludes administration units', () => {
    expect(isSmithyUpgradeableUnit(getUnitDefinition('ROMAN_CHIEF'))).toBe(
      false,
    );
    expect(isSmithyUpgradeableUnit(mockUnit)).toBe(true);
  });

  test('getSmithyUpgradeableUnitsByTribe excludes administration units', () => {
    const smithyUnits = getSmithyUpgradeableUnitsByTribe('romans');

    expect(smithyUnits).not.toContain(getUnitDefinition('ROMAN_CHIEF'));
    expect(smithyUnits).toContain(mockUnit);
  });

  test('calculateMaxUnits returns correct max number of units', () => {
    const resources = { wood: 1000, clay: 1000, iron: 1000, wheat: 1000 };
    const costs = [100, 200, 300, 400];
    const result = calculateMaxUnits(resources, costs);

    expect(result).toBe(2);
  });

  test('calculateMaxUnits returns 0 if resources are zero', () => {
    const resources = { wood: 0, clay: 0, iron: 0, wheat: 0 };
    const costs = [1, 1, 1, 1];

    expect(calculateMaxUnits(resources, costs)).toBe(0);
  });

  test('calculateUnitUpgradeCostForLevel returns correct cost at level 2', () => {
    const result = calculateUnitUpgradeCostForLevel(mockUnitId, 2);

    expect(result).toStrictEqual([600, 780, 960, 420]);
  });

  test('calculateUnitUpgradeDurationForLevel returns correct duration at level 2', () => {
    const result = calculateUnitUpgradeDurationForLevel(mockUnitId, 2);

    expect(result).toBe(2_024_000);
  });

  test('upgrade cost increases consistently with level', () => {
    const level2 = calculateUnitUpgradeCostForLevel(mockUnitId, 2);
    const level3 = calculateUnitUpgradeCostForLevel(mockUnitId, 3);

    for (const [level, cost] of level3.entries()) {
      expect(cost).toBeGreaterThan(level2[level]);
    }
  });

  test('upgrade duration increases with level', () => {
    const level2 = calculateUnitUpgradeDurationForLevel(mockUnitId, 2);
    const level3 = calculateUnitUpgradeDurationForLevel(mockUnitId, 3);

    expect(level3).toBeGreaterThan(level2);
  });

  test('calculateSmithyImprovedUnitValue returns unit attribute value for upgrade level', () => {
    expect(
      calculateSmithyImprovedUnitValue({
        baseValue: mockUnit.attack,
        level: 2,
        upkeep: mockUnit.unitWheatConsumption,
      }),
    ).toBeCloseTo(31.02147, 5);
  });

  test('applies the upkeep offset to level zero scout strength', () => {
    const strength = calculateSmithyImprovedUnitValue({
      baseValue: 35,
      level: 0,
      upkeep: 2,
    });

    expect(strength).toBeCloseTo(35.004171, 6);
  });

  test('upgrading a scout increases its zero base attack', () => {
    const attack = calculateSmithyImprovedUnitValue({
      baseValue: 0,
      level: 20,
      upkeep: 2,
    });

    expect(attack).toBeCloseTo(12.747503, 6);
  });

  test('calculateUnitResearchCost returns correct values', () => {
    const result = calculateUnitResearchCost(mockUnitId);

    expect(result).toStrictEqual([1000, 1300, 1600, 700]);
  });

  test('calculateUnitResearchDuration returns correct value', () => {
    const result = calculateUnitResearchDuration(mockUnitId);

    expect(result).toBe(14_080_000);
  });
});
