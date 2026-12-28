import { describe, expect, test } from 'vitest';
import { ZodError } from 'zod';
import { prepareTestDatabase } from '@pillage-first/api/testing';
import {
  combatDtoSchema,
  combatRequestDtoSchema,
} from '@pillage-first/types/dtos/combat';
import type {
  CombatInput,
  CombatParticipant,
} from '@pillage-first/types/models/combat';
import type { Effect } from '@pillage-first/types/models/effect';
import { resolveCombat, resolveScouting } from '../../combat-engine';
import { simulateCombat } from '../../http/controllers/combat-simulator-controllers';
import { matchRoute } from '../../http/route-matcher';

const participant = {
  tribe: 'romans',
  heroStats: null,
} satisfies Omit<CombatParticipant, 'troops'>;

const heroStats = {
  health: 100,
  attackPower: 0,
  damageReduction: 0,
  experienceModifier: 0,
  natarianAttackBonus: 0,
  attackBonus: 0,
  defenceBonus: 0,
  mounted: false,
};

const battle: CombatInput = {
  combatMode: 'attack',
  attacker: {
    ...participant,
    troops: [{ unitId: 'IMPERIAN', amount: 100, smithyImprovementLevel: 0 }],
    village: { breweryLevel: 0 },
  },
  defender: {
    ...participant,
    troops: [{ unitId: 'PRAETORIAN', amount: 100, smithyImprovementLevel: 0 }],
    village: { wallLevel: 0, residenceLevel: 0, trapCount: 0 },
    reinforcements: [],
  },
};

const catapultBattle: CombatInput = {
  ...battle,
  attacker: {
    ...battle.attacker,
    troops: [
      { unitId: 'ROMAN_CATAPULT', amount: 40, smithyImprovementLevel: 0 },
    ],
  },
  defender: { ...battle.defender, troops: [] },
};

describe(resolveCombat, () => {
  test('requires hero stats only for a participating hero', () => {
    const request = (
      amount: number,
      stats: CombatParticipant['heroStats'] = null,
    ) =>
      combatRequestDtoSchema.safeParse({
        ...battle,
        playerRole: 'attacker',
        attacker: {
          ...battle.attacker,
          heroStats: stats,
          troops: [{ unitId: 'HERO', amount, smithyImprovementLevel: 0 }],
        },
      });

    expect(request(0).success).toBe(true);
    expect(request(1, heroStats).success).toBe(true);
    expect(request(0, heroStats).error?.issues).toMatchObject([
      { path: ['attacker', 'heroStats'] },
    ]);
    expect(request(1).error?.issues).toMatchObject([
      { path: ['attacker', 'heroStats'] },
    ]);
  });

  test('rejects hero stats for defenders and reinforcements without heroes', () => {
    const result = combatRequestDtoSchema.safeParse({
      ...battle,
      playerRole: 'defender',
      defender: {
        ...battle.defender,
        heroStats,
        reinforcements: [{ ...participant, id: 'ally', troops: [], heroStats }],
      },
    });

    expect(result.error?.issues.map(({ path }) => path)).toEqual(
      expect.arrayContaining([
        ['defender', 'heroStats'],
        ['defender', 'reinforcements', 0, 'heroStats'],
      ]),
    );
  });
  test('reports two hits on the same simulated building using its remaining level', async () => {
    using database = await prepareTestDatabase();
    const body = combatRequestDtoSchema.parse({
      ...catapultBattle,
      playerRole: 'attacker',
      catapultTargets: [
        { buildingId: 'WAREHOUSE', level: 20 },
        { buildingId: 'WAREHOUSE', level: 5 },
      ],
    });
    const request = matchRoute('/combat-simulator', 'QUERY', body, {
      playerId: 1,
    });
    const { battle: result } = combatDtoSchema.parse(
      simulateCombat(database, { ...request, body }),
    );

    expect(result.siegeResults).toMatchObject([
      { buildingId: 'WAREHOUSE', fieldId: 1, levelBefore: 20, levelAfter: 16 },
      { buildingId: 'WAREHOUSE', fieldId: 1, levelBefore: 16, levelAfter: 11 },
    ]);
  });

  test('splits power between distinct buildings and skips demolition in raids', () => {
    const input: CombatInput = {
      ...catapultBattle,
      catapultTargets: [
        { buildingId: 'WAREHOUSE', level: 20 },
        { buildingId: 'GRANARY', level: 5 },
      ],
    };

    expect(resolveCombat(input).siegeResults).toMatchObject([
      { buildingId: 'WAREHOUSE', levelBefore: 20, levelAfter: 16 },
      { buildingId: 'GRANARY', levelBefore: 5, levelAfter: 0 },
    ]);
    expect(
      resolveCombat({ ...input, combatMode: 'raid' }).siegeResults,
    ).toEqual([]);
  });

  test.each([
    { amount: 20, trapCount: 19, expectedTargets: ['WAREHOUSE'] },
    { amount: 20, trapCount: 1, expectedTargets: ['WAREHOUSE'] },
    { amount: 21, trapCount: 1, expectedTargets: ['WAREHOUSE', 'GRANARY'] },
  ])(
    'applies the second-target cutoff after trapping $trapCount of $amount catapults',
    ({ amount, trapCount, expectedTargets }) => {
      const result = resolveCombat({
        ...catapultBattle,
        attacker: {
          ...catapultBattle.attacker,
          troops: [
            { unitId: 'ROMAN_CATAPULT', amount, smithyImprovementLevel: 0 },
          ],
        },
        defender: {
          ...catapultBattle.defender,
          tribe: 'gauls',
          village: { ...catapultBattle.defender.village, trapCount },
        },
        catapultTargets: [
          { buildingId: 'WAREHOUSE', level: 1 },
          { buildingId: 'GRANARY', level: 1 },
        ],
      });

      expect(result.siegeResults.map(({ buildingId }) => buildingId)).toEqual(
        expectedTargets,
      );
    },
  );

  test('accounts for Smithy levels and Stonemason durability in siege damage', () => {
    const input: CombatInput = {
      ...catapultBattle,
      catapultTargets: [{ buildingId: 'WAREHOUSE', level: 20 }],
    };

    expect(resolveCombat(input).siegeResults).toMatchObject([
      { levelAfter: 10 },
    ]);
    expect(
      resolveCombat({
        ...input,
        attacker: {
          ...input.attacker,
          troops: [
            {
              unitId: 'ROMAN_CATAPULT',
              amount: 40,
              smithyImprovementLevel: 20,
            },
          ],
        },
      }).siegeResults,
    ).toMatchObject([{ levelAfter: 0 }]);
    expect(
      resolveCombat({
        ...input,
        defender: {
          ...input.defender,
          village: { ...input.defender.village, stonemasonLevel: 20 },
        },
      }).siegeResults,
    ).toMatchObject([{ levelAfter: 18 }]);
  });

  test.each([
    ['attack', 10, 0],
    ['raid', 53, 47],
  ] as const)(
    'reports %s casualties and carry capacity through the simulator route',
    async (combatMode, attackers, defenders) => {
      using database = await prepareTestDatabase();

      const request = matchRoute(
        '/combat-simulator',
        'QUERY',
        { ...battle, combatMode, playerRole: 'attacker' },
        { playerId: 1 },
      );

      expect(request.controller).toBe(simulateCombat);

      const { battle: result } = combatDtoSchema.parse(
        simulateCombat(database, {
          ...request,
          body: combatRequestDtoSchema.parse(request.body),
        }),
      );

      expect(result.attacker.units[0].amountAfter).toBe(attackers);
      expect(result.defender.units[0].amountAfter).toBe(defenders);
      expect(result.statistics.attacker.supplyLost).toBe(100 - attackers);
      expect(result.outcome.totalCarryCapacity).toBe(50 * attackers);
    },
  );

  test.each([
    { name: 'MAX_SAFE_INTEGER Imperians', amounts: [Number.MAX_SAFE_INTEGER] },
    {
      name: 'oversized split Imperian rows',
      amounts: [500_000_000, 500_000_001],
    },
  ])('rejects $name during request validation', ({ amounts }) => {
    const body = {
      ...battle,
      playerRole: 'attacker',
      attacker: {
        ...battle.attacker,
        troops: amounts.map((amount) => ({
          unitId: 'IMPERIAN',
          amount,
          smithyImprovementLevel: 0,
        })),
      },
    };

    expect(() =>
      matchRoute('/combat-simulator', 'QUERY', body, { playerId: 1 }),
    ).toThrow(ZodError);
  });

  test('counts reinforcements toward the defender troop limit', () => {
    const troop = {
      unitId: 'PRAETORIAN',
      amount: 500_000_000,
      smithyImprovementLevel: 0,
    };
    const requestWithReinforcements = (amount: number) => ({
      ...battle,
      playerRole: 'attacker',
      defender: {
        ...battle.defender,
        troops: [troop],
        reinforcements: [
          { ...participant, id: 'support', troops: [{ ...troop, amount }] },
        ],
      },
    });

    expect(
      combatRequestDtoSchema.safeParse(requestWithReinforcements(500_000_000))
        .success,
    ).toBe(true);
    expect(
      combatRequestDtoSchema.safeParse(requestWithReinforcements(500_000_001))
        .error?.issues,
    ).toMatchObject([{ path: ['defender', 'troops'] }]);
  });

  test('rounds Imperian raid casualties once per unit type for split rows', () => {
    const imperians = {
      unitId: 'IMPERIAN',
      amount: 2,
      smithyImprovementLevel: 0,
    } as const;
    const input: CombatInput = {
      ...battle,
      combatMode: 'raid',
      attacker: { ...battle.attacker, troops: [imperians] },
      defender: {
        ...battle.defender,
        troops: [
          { unitId: 'PRAETORIAN', amount: 2, smithyImprovementLevel: 0 },
        ],
      },
    };
    const splitImperians = { ...imperians, amount: 1 };
    const result = resolveCombat(input);
    const splitResult = resolveCombat(
      combatRequestDtoSchema.parse({
        ...input,
        playerRole: 'attacker',
        attacker: {
          ...input.attacker,
          troops: [splitImperians, splitImperians],
        },
      }),
    );

    expect(result.attacker.units).toMatchObject([
      { unitId: 'IMPERIAN', amountBefore: 2, amountAfter: 1 },
    ]);
    expect(splitResult).toEqual(result);
  });

  test('weights reinforcement defence by the attacking strength mix', () => {
    const result = resolveCombat({
      ...battle,
      attacker: {
        ...battle.attacker,
        tribe: 'gauls',
        troops: [
          {
            unitId: 'THEUTATES_THUNDER',
            amount: 100,
            smithyImprovementLevel: 0,
          },
          { unitId: 'SWORDSMAN', amount: 50, smithyImprovementLevel: 0 },
        ],
      },
      defender: {
        ...battle.defender,
        troops: [],
        reinforcements: [
          { ...participant, id: 'support', troops: battle.defender.troops },
        ],
      },
    });

    expect(result.statistics.defender.points).toBe(4306);
    expect(result.statistics.defender.resourcesLostByType).toEqual([
      10000, 13000, 16000, 7000,
    ]);
    expect(result.attacker.units.map(({ amountAfter }) => amountAfter)).toEqual(
      [79, 40],
    );
    expect(result.defender.reinforcements[0].units[0].amountAfter).toBe(0);
  });

  test('administration units receive no level zero Smithy offset', () => {
    const result = resolveCombat({
      ...battle,
      attacker: {
        ...battle.attacker,
        troops: [
          { unitId: 'ROMAN_CHIEF', amount: 100, smithyImprovementLevel: 0 },
        ],
      },
    });

    expect(result.statistics.attacker.points).toBe(5000);
  });

  test('combines static building defence with scoped effects and Smithy upgrades', () => {
    const attackBonus: Effect = {
      id: 'attack',
      type: 'bonus',
      scope: 'village',
      tileId: 1,
      source: 'building',
      sourceSpecifier: null,
      value: 1.1,
    };

    const result = resolveCombat(
      {
        ...battle,
        attacker: {
          ...battle.attacker,
          troops: [
            { unitId: 'IMPERIAN', amount: 100, smithyImprovementLevel: 20 },
          ],
        },
        defender: {
          ...battle.defender,
          troops: [],
          village: { wallLevel: 10, residenceLevel: 5, trapCount: 0 },
        },
      },
      {
        attacker: {
          tileId: 1,
          effects: [attackBonus, { ...attackBonus, tileId: 2 }],
        },
        defender: {
          tileId: 3,
          effects: [
            { ...attackBonus, id: 'defence', scope: 'kingdom', value: 2 },
          ],
        },
      },
    );

    expect(result.statistics.attacker.points).toBe(9554);
    expect(result.statistics.defender.points).toBe(430);
  });

  test('adds base defence to the animals defending an oasis', () => {
    const result = resolveCombat({
      ...battle,
      defender: {
        ...battle.defender,
        tribe: 'nature',
        troops: [{ unitId: 'RAT', amount: 1, smithyImprovementLevel: 0 }],
      },
    });

    expect(result.statistics.defender.points).toBe(35);
  });

  test('awards hero experience for Nature animals killed in a raid', () => {
    const result = resolveCombat({
      ...battle,
      combatMode: 'raid',
      attacker: {
        ...battle.attacker,
        heroStats: { ...heroStats, attackPower: 100 },
        troops: [
          { unitId: 'LEGIONNAIRE', amount: 7, smithyImprovementLevel: 0 },
          { unitId: 'HERO', amount: 1, smithyImprovementLevel: 0 },
        ],
      },
      defender: {
        ...battle.defender,
        tribe: 'nature',
        troops: [
          { unitId: 'WILD_BOAR', amount: 11, smithyImprovementLevel: 0 },
          { unitId: 'WOLF', amount: 4, smithyImprovementLevel: 0 },
          { unitId: 'BEAR', amount: 5, smithyImprovementLevel: 0 },
        ],
      },
    });

    expect(result.statistics.defender).toMatchObject({
      supplyBefore: 45,
      supplyLost: 2,
    });
    expect(result.attacker.hero?.experienceGained).toBe(2);
  });

  test('leaves defenders untouched when traps catch every attacker', () => {
    const result = resolveCombat({
      ...battle,
      defender: {
        ...battle.defender,
        tribe: 'gauls',
        village: { ...battle.defender.village, trapCount: 100 },
      },
    });

    expect(result.attacker.units[0]).toMatchObject({
      amountAfter: 0,
      amountImprisoned: 100,
    });
    expect(result.defender.units[0].amountAfter).toBe(100);
    expect(result.statistics.attacker.supplyLost).toBe(0);
  });

  test('traps the same troop when the Hero and Legionnaire rows are reversed', () => {
    const troops = [
      { unitId: 'HERO', amount: 1, smithyImprovementLevel: 0 },
      { unitId: 'LEGIONNAIRE', amount: 1, smithyImprovementLevel: 0 },
    ] satisfies CombatParticipant['troops'];
    const input: CombatInput = {
      ...battle,
      combatMode: 'raid',
      attacker: {
        ...battle.attacker,
        heroStats: { ...heroStats, attackPower: 1_000 },
        troops,
      },
      defender: {
        ...battle.defender,
        tribe: 'gauls',
        troops: [{ unitId: 'PHALANX', amount: 1, smithyImprovementLevel: 0 }],
        village: { ...battle.defender.village, trapCount: 1 },
      },
    };

    const result = resolveCombat(input);
    const reversedResult = resolveCombat({
      ...input,
      attacker: { ...input.attacker, troops: troops.toReversed() },
    });

    expect(result).toEqual(reversedResult);
    expect(result.attacker.units).toMatchObject([
      { unitId: 'LEGIONNAIRE', amountImprisoned: 1 },
      { unitId: 'HERO', amountImprisoned: 0, amountAfter: 1 },
    ]);
  });

  test('rounds rescue deaths down separately for each trapped unit type', () => {
    const result = resolveCombat({
      ...battle,
      attacker: {
        ...battle.attacker,
        troops: [
          { unitId: 'LEGIONNAIRE', amount: 500, smithyImprovementLevel: 0 },
          { unitId: 'IMPERIAN', amount: 500, smithyImprovementLevel: 0 },
        ],
      },
      defender: {
        ...battle.defender,
        tribe: 'gauls',
        troops: [{ unitId: 'PHALANX', amount: 1, smithyImprovementLevel: 0 }],
        village: { ...battle.defender.village, trapCount: 6 },
      },
    });

    expect(result.outcome.trapsDestroyed).toBe(6);
    expect(result.attacker.units).toMatchObject([
      { amountAfter: 500, amountImprisoned: 0 },
      { amountAfter: 500, amountImprisoned: 0 },
    ]);
  });

  test('uses effective wall defence and reports final ram damage in the preview', async () => {
    using database = await prepareTestDatabase();
    const input: CombatInput = {
      ...battle,
      attacker: {
        ...battle.attacker,
        troops: [
          ...battle.attacker.troops,
          { unitId: 'ROMAN_RAM', amount: 100, smithyImprovementLevel: 0 },
        ],
      },
      defender: {
        ...battle.defender,
        village: { ...battle.defender.village, wallLevel: 10 },
      },
    };

    const request = matchRoute(
      '/combat-simulator',
      'QUERY',
      { ...input, playerRole: 'attacker' },
      { playerId: 1 },
    );
    const body = combatRequestDtoSchema.parse(request.body);
    const preview = (overrides: Partial<typeof body> = {}) =>
      combatDtoSchema.parse(
        simulateCombat(database, {
          ...request,
          body: { ...body, ...overrides },
        }),
      ).battle;
    const attack = preview();
    const raid = preview({ combatMode: 'raid' });
    const fortified = preview({
      defender: {
        ...body.defender,
        village: { ...body.defender.village, stonemasonLevel: 20 },
      },
    });

    expect(attack.statistics.defender.points).toBe(6809);
    expect(attack.siegeResults).toMatchObject([
      {
        buildingId: 'ROMAN_WALL',
        fieldId: 40,
        levelBefore: 10,
        levelAfter: 0,
        outcome: 'destroyed',
      },
    ]);
    expect(fortified.statistics.defender.points).toBe(7443);

    expect(raid.statistics.attacker.points).toBe(
      attack.statistics.attacker.points,
    );
    expect(raid.statistics.defender.points).toBe(8884);
    expect(raid.siegeResults).toEqual([]);
  });

  test('catapults cannot hit an existing wall requested as a target', () => {
    const result = resolveCombat({
      ...catapultBattle,
      defender: {
        ...catapultBattle.defender,
        village: { ...catapultBattle.defender.village, wallLevel: 20 },
      },
      catapultTargets: [{ buildingId: 'ROMAN_WALL', level: 20 }],
    });

    expect(result.siegeResults).toEqual([
      {
        requestedBuildingId: 'ROMAN_WALL',
        targeting: 'selected',
        buildingId: null,
        fieldId: null,
        levelBefore: null,
        levelAfter: null,
        outcome: 'no-target',
        reason: 'target-missing',
      },
    ]);
  });

  test('only rams damage the wall in a mixed siege', () => {
    const result = resolveCombat({
      ...battle,
      attacker: {
        ...battle.attacker,
        troops: [
          ...battle.attacker.troops,
          { unitId: 'ROMAN_RAM', amount: 40, smithyImprovementLevel: 0 },
          { unitId: 'ROMAN_CATAPULT', amount: 40, smithyImprovementLevel: 0 },
        ],
      },
      defender: {
        ...battle.defender,
        village: {
          ...battle.defender.village,
          wallLevel: 10,
          stonemasonLevel: 20,
        },
      },
      catapultTargets: [{ buildingId: 'ROMAN_WALL', level: 10 }],
    });

    expect(result.siegeResults).toMatchObject([
      {
        buildingId: 'ROMAN_WALL',
        fieldId: 40,
        levelBefore: 10,
        levelAfter: 6,
        outcome: 'damaged',
      },
      {
        requestedBuildingId: 'ROMAN_WALL',
        buildingId: null,
        outcome: 'no-target',
        reason: 'target-missing',
      },
    ]);
  });

  test('uses the casualty exponent for final ram damage in a large battle', () => {
    const result = resolveCombat({
      ...battle,
      attacker: {
        ...battle.attacker,
        troops: [
          { unitId: 'IMPERIAN', amount: 12_000, smithyImprovementLevel: 0 },
          { unitId: 'ROMAN_RAM', amount: 77, smithyImprovementLevel: 0 },
        ],
      },
      defender: {
        ...battle.defender,
        troops: [
          { unitId: 'PRAETORIAN', amount: 7_000, smithyImprovementLevel: 0 },
        ],
        village: { ...battle.defender.village, wallLevel: 20 },
      },
    });

    expect(result.siegeResults).toMatchObject([
      { buildingId: 'ROMAN_WALL', levelBefore: 20, levelAfter: 7 },
    ]);
  });

  test('trapped rams leave the wall at its original strength', () => {
    const result = resolveCombat({
      ...battle,
      attacker: {
        ...battle.attacker,
        troops: [
          { unitId: 'ROMAN_RAM', amount: 100, smithyImprovementLevel: 20 },
        ],
      },
      defender: {
        ...battle.defender,
        tribe: 'gauls',
        village: { ...battle.defender.village, wallLevel: 10, trapCount: 100 },
      },
    });

    expect(result.statistics.defender.points).toBe(8435);
    expect(result.siegeResults).toEqual([]);
  });

  test('counts catapult attack strength without calculating building damage', () => {
    const result = resolveCombat({
      ...battle,
      attacker: {
        ...battle.attacker,
        troops: [
          { unitId: 'ROMAN_CATAPULT', amount: 10, smithyImprovementLevel: 0 },
        ],
      },
      defender: {
        ...battle.defender,
        troops: [],
        village: { ...battle.defender.village, wallLevel: 10 },
      },
    });

    expect(result.statistics.attacker.points).toBe(750);
    expect(result.statistics.defender.points).toBe(148);
    expect(result.siegeResults).toEqual([]);
  });
});

describe('resolveScouting', () => {
  const scouts = (amount: number, smithyImprovementLevel = 0) => ({
    ...participant,
    troops: [
      { unitId: 'ROMAN_SCOUT' as const, amount, smithyImprovementLevel },
    ],
  });

  const mission = {
    attacker: scouts(10),
    defender: scouts(10),
    reinforcements: [],
    wallLevel: 0,
  };

  test('a lone scout bypasses normal defenders and flat wall defence', () => {
    const result = resolveScouting({
      ...mission,
      attacker: scouts(1),
      defender: battle.defender,
      wallLevel: 20,
    });

    expect(result.survivors).toEqual({ ROMAN_SCOUT: 1 });
    expect(result.casualties).toEqual({});
  });

  test('losses that round to zero do not reveal the mission', () => {
    const result = resolveScouting({ ...mission, defender: scouts(1) });

    expect(result.survivors).toEqual({ ROMAN_SCOUT: 10 });
    expect(result.casualties).toEqual({});
  });

  test('reinforcing scouts contribute resistance', () => {
    const result = resolveScouting({
      ...mission,
      defender: scouts(5),
      reinforcements: [scouts(5)],
    });

    expect(result).toMatchObject({
      survivors: { ROMAN_SCOUT: 6 },
      casualties: { ROMAN_SCOUT: 4 },
      attacker: { units: [{ amountBefore: 10, amountAfter: 6 }] },
    });
  });

  test('a level 10 wall lets 23 unupgraded scouts intercept all 18 attackers', () => {
    const result = resolveScouting({
      ...mission,
      attacker: scouts(18),
      defender: scouts(23),
      wallLevel: 10,
    });

    expect(result.survivors).toEqual({});
    expect(result.casualties).toEqual({ ROMAN_SCOUT: 18 });
  });

  test('level 20 scout resistance leaves 131 of 500 attacking scouts alive', () => {
    const result = resolveScouting({
      ...mission,
      attacker: scouts(500),
      defender: scouts(400, 20),
    });

    expect(result.survivors).toEqual({ ROMAN_SCOUT: 131 });
    expect(result.casualties).toEqual({ ROMAN_SCOUT: 369 });
  });

  test('walls multiply scout resistance', () => {
    const result = resolveScouting({ ...mission, wallLevel: 20 });

    expect(result.survivors).toEqual({});
    expect(result.casualties).toEqual({ ROMAN_SCOUT: 10 });
  });

  test('Smithy improvements affect both scouting and resistance', () => {
    const upgradedAttack = resolveScouting({
      ...mission,
      attacker: scouts(10, 20),
    });
    const upgradedDefence = resolveScouting({
      ...mission,
      defender: scouts(10, 20),
    });

    expect(upgradedAttack.attacker.units[0].amountAfter).toBeGreaterThan(6);
    expect(upgradedDefence.attacker.units[0].amountAfter).toBeLessThan(6);
  });
});
