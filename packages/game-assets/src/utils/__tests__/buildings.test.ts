import { describe, expect, test } from 'vitest';
import {
  calculateBuildingCancellationRefundForLevel,
  calculateBuildingCostForLevel,
  calculateBuildingDestructionDuration,
  calculateBuildingDurationForLevel,
  calculateBuildingEffectValues,
  calculateTotalCulturePointsForLevel,
  calculateTotalPopulationForLevel,
  getBuildingDataForLevel,
  getBuildingDefinition,
} from '../buildings';

describe('buildings utils', () => {
  describe(calculateBuildingEffectValues, () => {
    test('bakery wheat production bonus', () => {
      const building = getBuildingDefinition('BAKERY');
      const result = calculateBuildingEffectValues(building, 5, 'romans');

      expect(
        result.some(
          (e) =>
            e.effectId === 'wheatProduction' && e.currentLevelValue === 1.25,
        ),
      ).toBe(true);
    });

    test('clay pit clay production', () => {
      const building = getBuildingDefinition('CLAY_PIT');
      const result = calculateBuildingEffectValues(building, 20, 'romans');

      expect(
        result.find((e) => e.effectId === 'clayProduction')!.currentLevelValue,
      ).toBe(3430);
    });

    test('bakery wheat production bonus values are increasing', () => {
      const building = getBuildingDefinition('BAKERY');
      const result = calculateBuildingEffectValues(building, 3, 'romans');

      expect(
        result.find(
          (e) =>
            e.effectId === 'wheatProduction' && e.currentLevelValue === 1.15,
        )!.areEffectValuesRising,
      ).toBe(true);
    });

    test('trade office merchant capacity is higher for romans', () => {
      const building = getBuildingDefinition('TRADE_OFFICE');

      const romanEffect = calculateBuildingEffectValues(
        building,
        20,
        'romans',
      ).find((effect) => effect.effectId === 'merchantCapacity')!;

      const gaulEffect = calculateBuildingEffectValues(
        building,
        20,
        'gauls',
      ).find((effect) => effect.effectId === 'merchantCapacity')!;

      expect(romanEffect.currentLevelValue).toBe(5);
      expect(gaulEffect.currentLevelValue).toBe(3);
    });

    test('cranny capacity is higher for gauls', () => {
      const building = getBuildingDefinition('CRANNY');

      const gaulEffect = calculateBuildingEffectValues(
        building,
        10,
        'gauls',
      ).find((effect) => effect.effectId === 'crannyCapacity')!;

      const romanEffect = calculateBuildingEffectValues(
        building,
        10,
        'romans',
      ).find((effect) => effect.effectId === 'crannyCapacity')!;

      expect(gaulEffect.currentLevelValue).toBe(2000);
      expect(romanEffect.currentLevelValue).toBe(1000);
    });
  });

  describe(getBuildingDataForLevel, () => {
    test('main building level 1', () => {
      const { isMaxLevel, nextLevelPopulation, nextLevelResourceCost } =
        getBuildingDataForLevel('MAIN_BUILDING', 1);

      expect(isMaxLevel).toBe(false);
      expect(nextLevelPopulation).toBe(3);
      expect(nextLevelResourceCost).toStrictEqual([90, 55, 80, 30]);
    });

    test('main building level 20', () => {
      const { isMaxLevel } = getBuildingDataForLevel('MAIN_BUILDING', 20);

      expect(isMaxLevel).toBe(true);
    });
  });

  describe(calculateBuildingCostForLevel, () => {
    test('should calculate correct building cost', () => {
      const cost = calculateBuildingCostForLevel('MAIN_BUILDING', 1);

      expect(cost).toStrictEqual([70, 40, 60, 20]);
    });
  });

  describe(calculateBuildingCancellationRefundForLevel, () => {
    test('refunds exactly 55% at 43% completion before truncation', () => {
      expect(
        calculateBuildingCancellationRefundForLevel('BAKERY', 1, 0.43),
      ).toStrictEqual([660, 814, 478, 880]);
    });

    test('preserves whole units with a repeating refund rate', () => {
      expect(
        calculateBuildingCancellationRefundForLevel('WHEAT_FIELD', 7, 0.06),
      ).toStrictEqual([1428, 1836, 1428, 408]);
    });

    test('still truncates fractional units just past a refund boundary', () => {
      expect(
        calculateBuildingCancellationRefundForLevel('BAKERY', 1, 0.430000001),
      ).toStrictEqual([659, 813, 478, 879]);
    });

    test('should calculate 95% refund for <= 5% completion', () => {
      const refundAt0 = calculateBuildingCancellationRefundForLevel(
        'MAIN_BUILDING',
        1,
        0,
      );
      // Cost is [70, 40, 60, 20]. 95% is [66.5, 38, 57, 19]. trunc -> [66, 38, 57, 19]
      expect(refundAt0).toStrictEqual([66, 38, 57, 19]);

      const refundAt5 = calculateBuildingCancellationRefundForLevel(
        'MAIN_BUILDING',
        1,
        0.05,
      );

      expect(refundAt5).toStrictEqual([66, 38, 57, 19]);
    });

    test('should calculate proportional refund for > 5% completion', () => {
      // At 50% completion:
      // refundPercentage = 0.95 - (0.5 - 0.05) / (1 - 0.05)
      // refundPercentage = 0.95 - 0.45 / 0.95 = 0.95 - 0.47368 = 0.47632
      const refundAt50 = calculateBuildingCancellationRefundForLevel(
        'MAIN_BUILDING',
        1,
        0.5,
      );
      // 70 * 0.47632 = 33.34 -> 33
      // 40 * 0.47632 = 19.05 -> 19
      // 60 * 0.47632 = 28.57 -> 28
      // 20 * 0.47632 = 9.52 -> 9
      expect(refundAt50).toStrictEqual([33, 19, 28, 9]);
    });

    test('should cap refund at 40%', () => {
      const refundAt99 = calculateBuildingCancellationRefundForLevel(
        'MAIN_BUILDING',
        1,
        0.99,
      );
      // 70 * 0.4 = 28
      // 40 * 0.4 = 16
      // 60 * 0.4 = 24
      // 20 * 0.4 = 8
      expect(refundAt99).toStrictEqual([28, 16, 24, 8]);

      const refundAt100 = calculateBuildingCancellationRefundForLevel(
        'MAIN_BUILDING',
        1,
        1,
      );

      expect(refundAt100).toStrictEqual([28, 16, 24, 8]);
    });
  });

  describe(calculateBuildingDurationForLevel, () => {
    test('should calculate correct duration for level 1', () => {
      const duration = calculateBuildingDurationForLevel('MAIN_BUILDING', 1);

      expect(duration).toBe(2_000_000);
    });
  });

  describe(calculateBuildingDestructionDuration, () => {
    test('should calculate demolition duration based on level and speed', () => {
      const duration = calculateBuildingDestructionDuration(6, 2);

      expect(duration).toBe(900_000);
    });
  });

  describe(calculateTotalCulturePointsForLevel, () => {
    test('main building produces X culture points at level 0', () => {
      const totalCulturePoints = calculateTotalCulturePointsForLevel(
        'MAIN_BUILDING',
        0,
      );

      expect(totalCulturePoints).toBe(0);
    });

    test('main building produces X culture points at level 20', () => {
      const totalCulturePoints = calculateTotalCulturePointsForLevel(
        'MAIN_BUILDING',
        20,
      );

      expect(totalCulturePoints).toBe(77);
    });
  });

  describe(calculateTotalPopulationForLevel, () => {
    test('main building produces X population at level 0', () => {
      const totalPopulation = calculateTotalPopulationForLevel(
        'MAIN_BUILDING',
        0,
      );

      expect(totalPopulation).toBe(0);
    });

    test('main building produces X population at level 20', () => {
      const totalPopulation = calculateTotalPopulationForLevel(
        'MAIN_BUILDING',
        20,
      );

      expect(totalPopulation).toBe(41);
    });
  });
});

test('Horse Drinking Trough reduces training time in both stables by one percent per level', () => {
  const effects = getBuildingDefinition('HORSE_DRINKING_TROUGH').effects(
    'romans',
  );

  expect(effects).toHaveLength(2);

  for (const effect of effects) {
    expect(effect.valuesPerLevel[1]).toBe(0.99);
    expect(effect.valuesPerLevel[13]).toBe(0.87);
    expect(effect.valuesPerLevel[14]).toBe(0.86);
    expect(effect.valuesPerLevel[20]).toBe(0.8);
  }
});
