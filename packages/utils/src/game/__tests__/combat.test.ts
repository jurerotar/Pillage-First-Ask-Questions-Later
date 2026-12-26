import { describe, expect, test } from 'vitest';
import { getWallBuildingId } from '@pillage-first/game-assets/village';
import type { BattleUnit } from '@pillage-first/types/models/battle';
import { TRIBES } from '@pillage-first/types/models/tribe';
import {
  calculateBattleUnitLosses,
  calculateCombatStatistics,
  calculateLootableCarryCapacity,
  calculateSurvivingCarryCapacity,
  canAttackerSeeDefendingTroops,
  distributeLoot,
  getBuildingDefence,
  getCatapultTargetBuildingIds,
  getCatapultTargetCount,
  getEffectiveWallLevel,
  getSurvivorsAndCasualties,
} from '../combat';

describe(getCatapultTargetBuildingIds, () => {
  test('offers no specific building below Rally Point level 5', () => {
    expect(getCatapultTargetBuildingIds(4, 'romans')).toEqual([]);
  });

  test.each([5, 9])(
    'offers only resource targets at Rally Point level %i',
    (level) => {
      expect(getCatapultTargetBuildingIds(level, 'romans')).toEqual([
        'WOODCUTTER',
        'CLAY_PIT',
        'IRON_MINE',
        'WHEAT_FIELD',
        'BRICKYARD',
        'IRON_FOUNDRY',
        'SAWMILL',
        'GRAIN_MILL',
        'BAKERY',
      ]);
    },
  );

  test('offers eligible buildings at level 10 and excludes protected or foreign buildings', () => {
    const targets = getCatapultTargetBuildingIds(10, 'gauls');

    expect(targets).toContain('WAREHOUSE');
    expect(targets).not.toContain('CRANNY');
    expect(targets).not.toContain('TRAPPER');
    expect(targets).not.toContain('BREWERY');
  });

  test.each(TRIBES)('excludes the %s wall from catapult targets', (tribe) => {
    expect(getCatapultTargetBuildingIds(20, tribe)).not.toContain(
      getWallBuildingId(tribe),
    );
  });

  test('offers only buildings without tribe restrictions when the target tribe is unknown', () => {
    const targets = getCatapultTargetBuildingIds(10, undefined);

    expect(targets).toContain('WAREHOUSE');
    expect(targets).not.toContain('GAUL_WALL');
    expect(targets).not.toContain('ROMAN_WALL');
  });
});

describe(getCatapultTargetCount, () => {
  test.each([
    [19, 20, 1],
    [20, 19, 1],
    [20, 20, 2],
  ])(
    'at Rally Point level %i with %i catapults allows %i targets',
    (level, count, targets) => {
      expect(getCatapultTargetCount(level, count)).toBe(targets);
    },
  );
});

describe(getBuildingDefence, () => {
  test.each([
    ['romans', 10, 100, 1.344],
    ['romans', 20, 200, 1.806],
    ['huns', 20, 120, 1.347],
  ] as const)(
    'calculates %s wall defence at level %i',
    (tribe, level, flatDefence, wallMultiplier) => {
      expect(getBuildingDefence(tribe, level, 0)).toStrictEqual({
        flatDefence,
        wallMultiplier,
      });
    },
  );
});

describe(getEffectiveWallLevel, () => {
  test.each([
    [7, 23.9, 4],
    [7, 24, 3],
    [6, 20.4, 3],
    [6, 20.5, 2],
    [7, 105, 0],
  ])(
    'suppresses a level-%i wall with %d ram power to level %i',
    (wall, ramPower, expected) => {
      // Equal strengths give half the submitted ram power.
      expect(getEffectiveWallLevel(wall, 1, ramPower, 1000, 1000)).toBe(
        expected,
      );
    },
  );
});

describe(calculateBattleUnitLosses, () => {
  test('reports no casualties when all troops remain', () => {
    const unit = {
      amountBefore: 100,
      amountAfter: 100,
      amountHospitalized: 0,
      amountImprisoned: 0,
      amountBandaged: 0,
      amountConsumed: 0,
    };

    const losses = calculateBattleUnitLosses(unit);

    expect(losses).toStrictEqual({ casualties: 0, dead: 0 });
    expect(
      unit.amountAfter +
        unit.amountHospitalized +
        unit.amountImprisoned +
        losses.dead,
    ).toBe(unit.amountBefore);
  });

  test('separates deaths, hospitalized casualties, and prisoners', () => {
    const unit = {
      amountBefore: 100,
      amountAfter: 60,
      amountHospitalized: 10,
      amountImprisoned: 20,
      amountBandaged: 0,
      amountConsumed: 0,
    };

    const losses = calculateBattleUnitLosses(unit);

    expect(losses).toStrictEqual({ casualties: 20, dead: 10 });
    expect(
      unit.amountAfter +
        unit.amountHospitalized +
        unit.amountImprisoned +
        losses.dead,
    ).toBe(unit.amountBefore);
  });

  test('reports no casualties when all troops are imprisoned', () => {
    const unit = {
      amountBefore: 100,
      amountAfter: 0,
      amountHospitalized: 0,
      amountImprisoned: 100,
      amountBandaged: 0,
      amountConsumed: 0,
    };

    const losses = calculateBattleUnitLosses(unit);

    expect(losses).toStrictEqual({ casualties: 0, dead: 0 });
    expect(
      unit.amountAfter +
        unit.amountHospitalized +
        unit.amountImprisoned +
        losses.dead,
    ).toBe(unit.amountBefore);
  });

  test('reports no deaths when all casualties are hospitalized', () => {
    const unit = {
      amountBefore: 100,
      amountAfter: 0,
      amountHospitalized: 100,
      amountImprisoned: 0,
      amountBandaged: 0,
      amountConsumed: 0,
    };

    const losses = calculateBattleUnitLosses(unit);

    expect(losses).toStrictEqual({ casualties: 100, dead: 0 });
    expect(
      unit.amountAfter +
        unit.amountHospitalized +
        unit.amountImprisoned +
        losses.dead,
    ).toBe(unit.amountBefore);
  });

  test('reports all troops dead when none remain or can recover', () => {
    const unit = {
      amountBefore: 100,
      amountAfter: 0,
      amountHospitalized: 0,
      amountImprisoned: 0,
      amountBandaged: 0,
      amountConsumed: 0,
    };

    const losses = calculateBattleUnitLosses(unit);

    expect(losses).toStrictEqual({ casualties: 100, dead: 100 });
    expect(
      unit.amountAfter +
        unit.amountHospitalized +
        unit.amountImprisoned +
        losses.dead,
    ).toBe(unit.amountBefore);
  });
});

describe('combat recovery and consumed units', () => {
  test('excludes bandaged troops from permanent deaths', () => {
    const unit = {
      amountBefore: 100,
      amountAfter: 50,
      amountHospitalized: 10,
      amountImprisoned: 5,
      amountBandaged: 8,
      amountConsumed: 0,
    };

    const losses = calculateBattleUnitLosses(unit);

    expect(losses).toStrictEqual({ casualties: 45, dead: 27 });
    expect(
      unit.amountAfter +
        unit.amountHospitalized +
        unit.amountImprisoned +
        unit.amountBandaged +
        unit.amountConsumed +
        losses.dead,
    ).toBe(unit.amountBefore);
  });

  test('does not count a consumed chief as a casualty or resource loss', () => {
    const unit = {
      unitId: 'ROMAN_CHIEF' as const,
      amountBefore: 1,
      amountAfter: 0,
      amountHospitalized: 0,
      amountImprisoned: 0,
      amountBandaged: 0,
      amountConsumed: 1,
      unitWheatConsumption: 4,
      baseRecruitmentCost: [100, 200, 300, 400] as [
        number,
        number,
        number,
        number,
      ],
    };

    const losses = calculateBattleUnitLosses(unit);
    const statistics = calculateCombatStatistics([unit]);

    expect(losses).toStrictEqual({ casualties: 0, dead: 0 });
    expect(statistics).toStrictEqual({
      supplyBefore: 4,
      supplyLost: 0,
      resourcesLost: 0,
      resourcesLostByType: [0, 0, 0, 0],
    });
  });

  test('excludes bandage recoveries from replacement costs while retaining hospital healing costs', () => {
    const statistics = calculateCombatStatistics([
      {
        unitId: 'LEGIONNAIRE',
        amountBefore: 100,
        amountAfter: 50,
        amountHospitalized: 10,
        amountImprisoned: 5,
        amountBandaged: 8,
        amountConsumed: 0,
        unitWheatConsumption: 1,
        baseRecruitmentCost: [120, 100, 150, 30],
      },
    ]);

    expect(statistics).toStrictEqual({
      supplyBefore: 100,
      supplyLost: 45,
      resourcesLost: 14800,
      resourcesLostByType: [4440, 3700, 5550, 1110],
    });
  });
});

describe(calculateLootableCarryCapacity, () => {
  test('subtracts cranny capacity from total available loot', () => {
    expect(calculateLootableCarryCapacity([100, 100, 100, 100], 500, 100)).toBe(
      300,
    );
  });

  test('does not exceed troop carry capacity', () => {
    expect(calculateLootableCarryCapacity([100, 100, 100, 100], 50, 100)).toBe(
      50,
    );
  });

  test('returns 0 when cranny protects all available resources', () => {
    expect(calculateLootableCarryCapacity([10, 20, 30, 40], 500, 100)).toBe(0);
  });
});

describe(distributeLoot, () => {
  test('returns no loot when carry capacity is 0', () => {
    expect(distributeLoot([100, 100, 100, 100], 0)).toStrictEqual([0, 0, 0, 0]);
  });

  test('does not loot more than available resources', () => {
    expect(distributeLoot([10, 20, 30, 40], 1000)).toStrictEqual([
      10, 20, 30, 40,
    ]);
  });

  test('distributes carry capacity evenly across available resources', () => {
    expect(distributeLoot([100, 100, 100, 100], 40)).toStrictEqual([
      10, 10, 10, 10,
    ]);
  });

  test('redistributes capacity when a resource is exhausted', () => {
    expect(distributeLoot([1000, 20, 300, 5], 250)).toStrictEqual([
      113, 20, 112, 5,
    ]);
  });

  test('skips empty resource buckets', () => {
    expect(distributeLoot([0, 100, 0, 50], 75)).toStrictEqual([0, 38, 0, 37]);
  });
});

describe(calculateCombatStatistics, () => {
  test('returns zero statistics for an empty army', () => {
    expect(calculateCombatStatistics([])).toStrictEqual({
      supplyBefore: 0,
      supplyLost: 0,
      resourcesLost: 0,
      resourcesLostByType: [0, 0, 0, 0],
    });
  });

  test('totals mixed units using supplied upkeep and costs, excluding prisoners', () => {
    const statistics = calculateCombatStatistics([
      {
        unitId: 'LEGIONNAIRE',
        amountBefore: 10,
        amountAfter: 8,
        amountHospitalized: 0,
        amountImprisoned: 0,
        amountBandaged: 0,
        amountConsumed: 0,
        unitWheatConsumption: 1,
        baseRecruitmentCost: [120, 100, 150, 30],
      },
      {
        unitId: 'EQUITES_IMPERATORIS',
        amountBefore: 10,
        amountAfter: 6,
        amountHospitalized: 1,
        amountImprisoned: 2,
        amountBandaged: 0,
        amountConsumed: 0,
        unitWheatConsumption: 3,
        baseRecruitmentCost: [550, 440, 320, 100],
      },
    ]);

    expect(statistics).toStrictEqual({
      supplyBefore: 40,
      supplyLost: 8,
      resourcesLost: 3620,
      resourcesLostByType: [1340, 1080, 940, 260],
    });
  });

  test('counts no losses when all missing troops are prisoners', () => {
    const statistics = calculateCombatStatistics([
      {
        unitId: 'LEGIONNAIRE',
        amountBefore: 10,
        amountAfter: 0,
        amountHospitalized: 0,
        amountImprisoned: 10,
        amountBandaged: 0,
        amountConsumed: 0,
        unitWheatConsumption: 1,
        baseRecruitmentCost: [120, 100, 150, 30],
      },
    ]);

    expect(statistics).toStrictEqual({
      supplyBefore: 10,
      supplyLost: 0,
      resourcesLost: 0,
      resourcesLostByType: [0, 0, 0, 0],
    });
  });
});

describe(calculateSurvivingCarryCapacity, () => {
  test('returns zero capacity for an empty army', () => {
    expect(calculateSurvivingCarryCapacity([])).toBe(0);
  });

  test('uses surviving amounts and supplied carry values', () => {
    const capacity = calculateSurvivingCarryCapacity([
      { amountAfter: 8, unitCarryCapacity: 75 },
      { amountAfter: 6, unitCarryCapacity: 150 },
      { amountAfter: 0, unitCarryCapacity: 100 },
      { amountAfter: 10, unitCarryCapacity: 0 },
    ]);

    expect(capacity).toBe(1500);
  });
});

const unit = (overrides: Partial<BattleUnit> = {}): BattleUnit => ({
  unitId: 'LEGIONNAIRE',
  amountBefore: 100,
  amountAfter: 0,
  amountHospitalized: 0,
  amountImprisoned: 0,
  amountBandaged: 0,
  amountConsumed: 0,
  ...overrides,
});

test('groups survivors and casualties without counting prisoners or consumed units as losses', () => {
  const result = getSurvivorsAndCasualties([
    unit({ amountBefore: 10, amountAfter: 6, amountImprisoned: 2 }),
    unit({ amountBefore: 5, amountAfter: 4 }),
    unit({ unitId: 'ROMAN_CHIEF', amountBefore: 1, amountConsumed: 1 }),
  ]);

  expect(result).toEqual({
    survivors: { LEGIONNAIRE: 10 },
    casualties: { LEGIONNAIRE: 3 },
  });
});

describe(canAttackerSeeDefendingTroops, () => {
  test('reveals defenders when an attacker survives', () => {
    const attackers = [unit({ amountAfter: 1 })];
    const defenders = [unit({ amountAfter: 100 })];

    expect(canAttackerSeeDefendingTroops(attackers, defenders)).toBe(true);
  });

  test('reveals defenders at exactly 25 percent killed', () => {
    const defenders = [unit({ amountAfter: 75 })];

    expect(canAttackerSeeDefendingTroops([unit()], defenders)).toBe(true);
  });

  test('hides defenders below 25 percent killed with no returning attackers', () => {
    const defenders = [unit({ amountAfter: 76 })];

    expect(canAttackerSeeDefendingTroops([unit()], defenders)).toBe(false);
  });

  test('counts reinforcing troops in the defending army', () => {
    const defenders = [unit(), unit({ amountBefore: 400, amountAfter: 400 })];

    expect(canAttackerSeeDefendingTroops([unit()], defenders)).toBe(false);
  });

  test('hides defenders when every attacker is trapped', () => {
    const attackers = [
      unit({ amountImprisoned: 100 }),
      unit({ unitId: 'HERO', amountBefore: 1, amountImprisoned: 1 }),
    ];

    expect(canAttackerSeeDefendingTroops(attackers, [unit()])).toBe(false);
    expect(canAttackerSeeDefendingTroops(attackers, [])).toBe(false);
  });

  test('allows a survivor to reveal defenders despite other trapped troops', () => {
    const attackers = [unit({ amountImprisoned: 99, amountAfter: 1 })];

    expect(
      canAttackerSeeDefendingTroops(attackers, [unit({ amountAfter: 100 })]),
    ).toBe(true);
  });

  test('does not count recovered or captured defenders as killed', () => {
    const defenders = [
      unit({
        amountAfter: 60,
        amountHospitalized: 10,
        amountBandaged: 10,
        amountImprisoned: 10,
      }),
    ];

    expect(canAttackerSeeDefendingTroops([unit()], defenders)).toBe(false);
  });

  test('does not reveal empty defenses when no attacker returns', () => {
    expect(canAttackerSeeDefendingTroops([unit()], [])).toBe(false);
    expect(canAttackerSeeDefendingTroops([], [])).toBe(false);
  });
});
