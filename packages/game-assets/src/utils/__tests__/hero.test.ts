import { describe, expect, test } from 'vitest';
import {
  calculateHealthRegenerationInterval,
  calculateHeroAttributePoints,
  calculateHeroLevel,
  calculateHeroRevivalCost,
  calculateHeroRevivalTime,
} from '../hero';

describe(calculateHeroAttributePoints, () => {
  test.each([
    [0, 4],
    [98, 396],
    [99, 400],
    [100, 400],
    [150, 400],
  ])('level %i has %i attribute points available', (level, points) => {
    expect(calculateHeroAttributePoints(level)).toBe(points);
  });
});

describe(calculateHeroLevel, () => {
  test.each([
    [29, 58],
    [79, 29],
    [107, 57],
    [108, 58],
    [237, 58],
    [358, 29],
    [414, 57],
    [416, 58],
    [645, 58],
    [837, 29],
    [921, 57],
    [924, 58],
  ])('at %i XP progress is exactly %i%%', (xp, expected) => {
    expect(calculateHeroLevel(xp).percentToNextLevel).toBe(expected);
  });

  test('should return level 0 at 0 exp', () => {
    expect(calculateHeroLevel(0)).toStrictEqual({
      level: 0,
      currentLevelExp: 0,
      expToNextLevel: 50,
      percentToNextLevel: 0,
    });
  });

  test('should return level 1 at 50 exp', () => {
    expect(calculateHeroLevel(50)).toStrictEqual({
      level: 1,
      currentLevelExp: 50,
      expToNextLevel: 100,
      percentToNextLevel: 0,
    });
  });

  test('should return level 2 at 150 exp', () => {
    expect(calculateHeroLevel(150)).toStrictEqual({
      level: 2,
      currentLevelExp: 150,
      expToNextLevel: 150,
      percentToNextLevel: 0,
    });
  });

  test('should return level 3 at 300 exp', () => {
    expect(calculateHeroLevel(300)).toStrictEqual({
      level: 3,
      currentLevelExp: 300,
      expToNextLevel: 200,
      percentToNextLevel: 0,
    });
  });

  test('should return level 5 at 1000 exp', () => {
    expect(calculateHeroLevel(1000)).toStrictEqual({
      level: 5,
      currentLevelExp: 750,
      expToNextLevel: 50,
      percentToNextLevel: 83, // Math.floor(250 / 300 * 100)
    });
  });

  test('should return level 6 at 1050 exp', () => {
    expect(calculateHeroLevel(1050)).toStrictEqual({
      level: 6,
      currentLevelExp: 1050,
      expToNextLevel: 350,
      percentToNextLevel: 0,
    });
  });
});

describe(calculateHeroRevivalCost, () => {
  test('should calculate revival cost for romans at level 0', () => {
    const result = calculateHeroRevivalCost('romans', 0);

    expect(result).toStrictEqual([130, 115, 180, 75]);
  });

  test('should scale correctly for romans at level 1', () => {
    const result = calculateHeroRevivalCost('romans', 1);
    const expected = [270, 240, 375, 155];

    expect(result).toStrictEqual(expected);
  });

  test('should calculate correct cost for teutons at level 5', () => {
    const result = calculateHeroRevivalCost('teutons', 5);
    const expected = [1305, 940, 835, 545];

    expect(result).toStrictEqual(expected);
  });
});

describe(calculateHeroRevivalTime, () => {
  test('should calculate 30 minutes at level 1', () => {
    expect(calculateHeroRevivalTime(1)).toBe(30 * 60 * 1000);
  });

  test('should calculate 165 minutes at level 10', () => {
    expect(calculateHeroRevivalTime(10)).toBe(165 * 60 * 1000);
  });

  test('should cap at 6 hours (360 minutes)', () => {
    expect(calculateHeroRevivalTime(30)).toBe(360 * 60 * 1000);
    expect(calculateHeroRevivalTime(100)).toBe(360 * 60 * 1000);
  });
});

describe(calculateHealthRegenerationInterval, () => {
  const dayInMs = 24 * 60 * 60 * 1000;

  test('should return 0 when regeneration is 0', () => {
    expect(calculateHealthRegenerationInterval(0, 1)).toBe(0);
  });

  test('should return one hundredth of a day at 100 regeneration and speed 1', () => {
    expect(calculateHealthRegenerationInterval(100, 1)).toBe(dayInMs / 100);
  });

  test('should calculate duration correctly for 10 regeneration and speed 1', () => {
    expect(calculateHealthRegenerationInterval(10, 1)).toBe(dayInMs / 10);
  });

  test('should calculate duration correctly for 250 regeneration and speed 2', () => {
    expect(calculateHealthRegenerationInterval(250, 2)).toBe(dayInMs / 250 / 2);
  });

  test('should calculate duration correctly for 100 regeneration and speed 5', () => {
    expect(calculateHealthRegenerationInterval(100, 5)).toBe(dayInMs / 100 / 5);
  });
});
