// biome-ignore-all lint/suspicious/noConsole: This CLI prints comparison results.
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { createServer } from 'vite';
import { z } from 'zod';
import type { getUnitsByTribe } from '@pillage-first/game-assets/utils/units';
import type {
  CombatInput,
  CombatParticipant,
  CombatResult,
} from '@pillage-first/types/models/combat';
import type { resolveCombat } from '../packages/api/src/combat-engine';

const simulator = new URL('http://travian.kirilloid.ru/warsim2.php');
const endpoint = new URL('awar2.php', simulator);
// The simulator's version2mode('1.46') returns 9.
const referenceMode = '9';
const population = 1000;
const race = {
  romans: 0,
  teutons: 1,
  gauls: 2,
  nature: 3,
  natars: 4,
  egyptians: 5,
  huns: 6,
  spartans: 7,
};
const playable = ['romans', 'teutons', 'gauls', 'egyptians', 'huns'] as const;
const noHero = {
  health: 100,
  attackPower: 0,
  damageReduction: 0,
  experienceModifier: 0,
  natarianAttackBonus: 0,
  attackBonus: 0,
  defenceBonus: 0,
  mounted: false,
};

type Scenario = {
  id: string;
  group: string;
  input: CombatInput;
};

function makeScenarios(unitsByTribe: typeof getUnitsByTribe): Scenario[] {
  type Regiment = [slot: number, amount: number, upgrade?: number];
  const army = (
    tribe: CombatParticipant['tribe'],
    regiments: Regiment[],
  ): CombatParticipant => ({
    tribe,
    ownerId: null,
    homeVillageId: null,
    heroStats: noHero,
    troops: regiments.map(([slot, amount, smithyImprovementLevel = 0]) => ({
      unitId: unitsByTribe(tribe)[slot].id,
      amount,
      smithyImprovementLevel,
    })),
  });
  const battle = (
    group: string,
    suffix: string | number,
    attacker: CombatParticipant,
    defender: CombatParticipant,
    combatMode: CombatInput['combatMode'] = 'attack',
    village: Partial<CombatInput['defender']['village']> = {},
  ): Scenario => ({
    id: `${group}-${suffix}`,
    group,
    input: {
      combatMode,
      attacker: { ...attacker, village: { breweryLevel: 0 } },
      defender: {
        ...defender,
        village: { wallLevel: 0, residenceLevel: 0, trapCount: 0, ...village },
        reinforcements: [],
      },
    },
  });

  const scenarios: Scenario[] = [];
  for (const [a, attacker] of playable.entries()) {
    for (const [d, defender] of playable.entries()) {
      const suffix = `${attacker}-${defender}`;
      const cavalry = attacker === 'gauls' || attacker === 'huns' ? 3 : 4;
      const infantry = {
        romans: 2,
        teutons: 2,
        gauls: 1,
        egyptians: 2,
        huns: 0,
      }[attacker];
      const offense = army(attacker, [[infantry, 23 + 31 * a + 13 * d]]);
      const defense = army(defender, [
        [1, 21 + 17 * d + 7 * a],
        [0, 3 + 5 * d],
      ]);
      const mixed = army(attacker, [
        [0, 17 + 27 * d],
        [cavalry, 7 + 11 * a],
      ]);
      scenarios.push(
        battle('infantry-attack', suffix, offense, defense),
        battle('mixed-raid', suffix, mixed, defense, 'raid'),
        battle('fortifications', suffix, mixed, defense, 'attack', {
          wallLevel: 1 + ((7 * a + 3 * d) % 20),
          residenceLevel: 1 + ((a + 5 * d) % 20),
        }),
        battle(
          'smithy',
          suffix,
          army(attacker, [
            [infantry, 61 + 9 * d, 4 + 4 * a],
            [cavalry, 17 + a, 17 - a],
          ]),
          army(defender, [
            [1, 47 + 11 * a, 1 + 4 * d],
            [0, 21 + d, 20 - d],
          ]),
          (a + d) % 2 === 0 ? 'attack' : 'raid',
        ),
      );
    }
  }

  for (let i = 0; i < 8; i += 1) {
    const attacker = playable[i % playable.length];
    const defender = playable[(i + 1) % playable.length];
    const defenders = army(defender, [
      [1, 84 + 23 * i],
      [0, 11 + i],
    ]);
    const mode = i % 2 === 0 ? 'attack' : 'raid';
    const legions = army('romans', [[2, 45 + 27 * i]]);
    const offense = army(attacker, [
      [0, 121 + 42 * i],
      [5, 47 + i],
    ]);
    const rams = army(attacker, [
      [0, 210 + 47 * i],
      [6, 9 + 25 * i, i * 2],
    ]);
    scenarios.push(
      battle('rams', i, rams, defenders, 'attack', {
        wallLevel: 5 + 2 * i,
        stonemasonLevel: i * 2,
      }),
      battle('traps', i, legions, army('gauls', [[0, 20 + 19 * i]]), mode, {
        trapCount: 4 + 5 * i,
      }),
      battle(
        'oasis',
        i,
        offense,
        army('nature', [
          [i, 1 + i],
          [9, i + 1],
        ]),
        mode,
      ),
      battle(
        'large-armies',
        i,
        army(attacker, [
          [0, 1300 * (i + 1) ** 2],
          [5, 513 * (i + 1)],
        ]),
        army(defender, [
          [1, 2000 * (i + 1)],
          [0, 723 * (i + 1) ** 2],
        ]),
        mode,
      ),
    );

    const brewery = battle(
      'brewery',
      i,
      army('teutons', [
        [2, 60 + 15 * i],
        [5, 10 + i],
      ]),
      defenders,
      mode,
    );
    brewery.input.attacker.village.breweryLevel = 2 + 2 * i;
    scenarios.push(brewery);

    const reinforced = battle('reinforcements', i, offense, defenders, mode);
    reinforced.input.defender.reinforcements.push({
      ...army(playable[(i + 2) % playable.length], [
        [0, 13 + 19 * i, i],
        [1, 55 + i],
      ]),
      id: 'support',
    });
    scenarios.push(reinforced);

    const hero = battle('hero', i, offense, defenders, mode);
    hero.input.attacker.troops = [
      ...hero.input.attacker.troops,
      { unitId: 'HERO', amount: 1, smithyImprovementLevel: 0 },
    ];
    hero.input.attacker.heroStats = {
      ...noHero,
      health: 55 + 6 * i,
      attackPower: 100 + (attacker === 'romans' ? 100 : 80) * (3 + 4 * i),
      attackBonus: 4 * i,
      mounted: i % 2 === 0,
    };
    scenarios.push(hero);
  }

  scenarios.push(
    battle(
      'edge',
      'single-weak-unit',
      army('romans', [[0, 1]]),
      army('gauls', [[0, 1]]),
    ),
    battle(
      'edge',
      'near-even-attack',
      army('romans', [[2, 100]]),
      army('romans', [[1, 100]]),
    ),
    battle(
      'edge',
      'near-even-raid',
      army('romans', [[2, 100]]),
      army('romans', [[1, 100]]),
      'raid',
    ),
  );

  // These battles place ram power near a wall damage threshold, where the
  // fixed exponent and army-size exponent predict different final levels.
  const ramExponentCases = [
    { id: 'large-army', imperians: 12_000, rams: 77, praetorians: 7_000 },
    { id: 'strong-attacker', imperians: 25_000, rams: 80, praetorians: 15_000 },
    { id: 'strong-defender', imperians: 9_000, rams: 40, praetorians: 14_000 },
    {
      id: 'very-large-defence',
      imperians: 80_000,
      rams: 37,
      praetorians: 120_000,
    },
  ];
  for (const { id, imperians, rams, praetorians } of ramExponentCases) {
    scenarios.push(
      battle(
        'ram-exponent',
        id,
        army('romans', [
          [2, imperians],
          [6, rams],
        ]),
        army('romans', [[1, praetorians]]),
        'attack',
        { wallLevel: 20 },
      ),
    );
  }

  const catapultCases = [
    { id: 'weak-defence', catapults: 40, levels: [20] },
    { id: 'near-destruction', catapults: 52, levels: [20] },
    { id: 'destruction', catapults: 53, levels: [20] },
    { id: 'insufficient-power', catapults: 5, levels: [19] },
    { id: 'low-level-target', catapults: 1, levels: [2] },
    { id: 'overwhelming-defence', catapults: 20, defenders: 500, levels: [10] },
    { id: 'smithy', catapults: 40, upgrade: 20, levels: [20] },
    { id: 'stonemason', catapults: 40, stonemason: 20, levels: [20] },
    { id: 'split-at-twenty', catapults: 20, levels: [10, 10] },
    { id: 'split-odd-count', catapults: 41, levels: [20, 5] },
    { id: 'split-unequal-levels', catapults: 40, levels: [20, 5] },
    { id: 'raid', catapults: 40, levels: [20, 5], mode: 'raid' },
  ] satisfies {
    id: string;
    catapults: number;
    levels: number[];
    defenders?: number;
    upgrade?: number;
    stonemason?: number;
    mode?: CombatInput['combatMode'];
  }[];

  const siegeCases = [
    {
      id: 'light-attack',
      rams: 9,
      catapults: 40,
      wall: 10,
      levels: [10, 10],
      defenders: 1,
    },
    {
      id: 'heavy-attack',
      rams: 100,
      catapults: 80,
      wall: 20,
      levels: [20, 20],
      defenders: 100,
    },
    {
      id: 'overwhelming-defence',
      rams: 1,
      catapults: 10,
      wall: 20,
      levels: [20],
      defenders: 500,
    },
    {
      id: 'smithy',
      rams: 30,
      catapults: 30,
      wall: 12,
      levels: [18],
      defenders: 50,
      upgrade: 20,
    },
    {
      id: 'stonemason',
      rams: 40,
      catapults: 40,
      wall: 10,
      levels: [20],
      defenders: 100,
      stonemason: 20,
    },
    {
      id: 'odd-split',
      rams: 45,
      catapults: 41,
      wall: 15,
      levels: [16, 8],
      defenders: 40,
    },
    {
      id: 'no-wall',
      rams: 51,
      catapults: 50,
      wall: 0,
      levels: [20, 10],
      defenders: 1,
    },
    {
      id: 'raid',
      rams: 51,
      catapults: 50,
      wall: 20,
      levels: [20, 10],
      defenders: 1,
      mode: 'raid',
    },
  ] satisfies {
    id: string;
    rams: number;
    catapults: number;
    wall: number;
    levels: number[];
    defenders: number;
    upgrade?: number;
    stonemason?: number;
    mode?: CombatInput['combatMode'];
  }[];

  const setCatapultTargets = (scenario: Scenario, levels: number[]) => {
    // Kirilloid accepts slot levels only. Use two distinct local buildings.
    scenario.input.catapultTargets = levels.map((level, index) => ({
      buildingId: index === 0 ? 'WAREHOUSE' : 'GRANARY',
      level,
    }));
    scenarios.push(scenario);
  };

  for (const {
    id,
    catapults,
    levels,
    defenders = 1,
    upgrade = 0,
    stonemason,
    mode,
  } of catapultCases) {
    setCatapultTargets(
      battle(
        'catapults',
        id,
        army('romans', [[7, catapults, upgrade]]),
        army('romans', [[1, defenders]]),
        mode,
        { stonemasonLevel: stonemason },
      ),
      levels,
    );
  }
  for (const {
    id,
    rams,
    catapults,
    wall,
    levels,
    defenders,
    upgrade = 0,
    stonemason,
    mode,
  } of siegeCases) {
    setCatapultTargets(
      battle(
        'siege',
        id,
        army('romans', [
          [2, 100],
          [6, rams, upgrade],
          [7, catapults, upgrade],
        ]),
        army('romans', [[1, defenders]]),
        mode,
        { wallLevel: wall, stonemasonLevel: stonemason },
      ),
      levels,
    );
  }
  return scenarios;
}

const counts = z.array(z.int().nonnegative()).min(10);
const rates = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]);
const level = z.int().nonnegative();
const levelChange = z.tuple([level, level]);
const referenceResponse = z.array(
  z.discriminatedUnion('type', [
    z.object({
      type: z.literal('def'),
      pob: z.int(),
      // PHP serializes its race-keyed array as a JSON list or object.
      units: z.union([z.array(counts), z.record(z.string(), counts)]),
    }),
    z.object({
      type: z.literal('off'),
      race: z.int(),
      units: counts,
      trapped: counts,
      losses: rates,
      dead_heroes: z.object({ '3': z.int().nonnegative() }),
      hero_health: z.number().nullable(),
      info: z.union([
        z.tuple([]),
        z.object({
          free: z
            .tuple([z.int().nonnegative(), z.int().nonnegative()])
            .optional(),
          wall: levelChange.optional(),
          bl: z
            .union([levelChange, z.tuple([level, level, level, level])])
            .optional(),
        }),
      ]),
    }),
    z.object({ type: z.literal('link'), id: z.string() }),
    z.object({ type: z.literal('warns'), mask: z.int() }),
    z.object({ type: z.literal('error'), message: z.string() }),
  ]),
);

function makeReferenceRunner(unitsByTribe: typeof getUnitsByTribe) {
  const slot = (
    tribe: CombatParticipant['tribe'],
    unitId: CombatParticipant['troops'][number]['unitId'],
  ) => {
    if (unitId === 'HERO') {
      return 10;
    }
    const index = unitsByTribe(tribe).findIndex(({ id }) => id === unitId);
    if (index < 0) {
      throw new Error(`No Kirilloid slot for ${tribe}/${unitId}`);
    }
    return index;
  };

  const encodeArmy = (participant: CombatParticipant) => {
    const u = Array<number>(10).fill(0);
    const U = Array<number>(8).fill(0);
    for (const troop of participant.troops) {
      const index = slot(participant.tribe, troop.unitId);
      if (index === 10) {
        continue;
      }
      u[index] = troop.amount;
      if (index < U.length) {
        U[index] = troop.smithyImprovementLevel;
      }
    }
    return { r: race[participant.tribe], u, U };
  };

  return async (
    { attacker, defender, combatMode, catapultTargets }: CombatInput,
    local: CombatResult,
  ) => {
    const defenders = [defender, ...defender.reinforcements];
    const { wallLevel, residenceLevel, trapCount, stonemasonLevel } =
      defender.village;
    const hero = attacker.troops.some(({ unitId }) => unitId === 'HERO');
    const { heroStats } = attacker;
    const strengthPerPoint = attacker.tribe === 'romans' ? 100 : 80;
    const data = [
      {
        p: population,
        r: race[defender.tribe],
        t: trapCount,
        w: wallLevel,
        R: residenceLevel,
        s: stonemasonLevel,
      },
      ...defenders.map((army) => ({ ...encodeArmy(army), side: 'def' })),
      {
        ...encodeArmy(attacker),
        side: 'off',
        R: combatMode === 'raid' ? 1 : 0,
        p: population,
        B: attacker.village.breweryLevel,
        ...(catapultTargets?.length && {
          b: [catapultTargets[0].level, catapultTargets[1]?.level ?? 0],
        }),
        ...(hero && {
          h: true,
          s: [
            heroStats.health,
            heroStats.attackBonus / 2,
            (heroStats.attackPower - 100) / strengthPerPoint,
            0,
          ],
          // Kirilloid's form omits this checkbox when unchecked.
          c: heroStats.mounted ? true : undefined,
          i: [0, 0, 0, 0, 0, 25],
          I: [0, 0],
        }),
      },
    ];
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: new URLSearchParams({
        data: JSON.stringify(data),
        mode: referenceMode,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new Error(`Kirilloid HTTP ${response.status}`);
    }
    const events = referenceResponse.parse(await response.json());
    const error = events.find((event) => event.type === 'error');
    if (error) {
      throw new Error(error.message);
    }
    const attacks = events.filter((event) => event.type === 'off');
    const defenses = events.filter((event) => event.type === 'def');
    const [attack] = attacks;
    const [defense] = defenses;
    if (
      attacks.length !== 1 ||
      defenses.length !== 1 ||
      attack.race !== race[attacker.tribe] ||
      defense.pob !== race[defender.tribe]
    ) {
      throw new Error('Kirilloid returned an unexpected battle report');
    }

    const differences: {
      field: string;
      local: number | null;
      kirilloid: number | null;
    }[] = [];
    const compare = (
      field: string,
      localValue: number | null,
      referenceValue: number | null,
    ) => {
      if (localValue !== referenceValue) {
        differences.push({
          field,
          local: localValue,
          kirilloid: referenceValue,
        });
      }
    };
    const info = Array.isArray(attack.info) ? undefined : attack.info;
    const free = info?.free;
    if (free && attacker.troops.length !== 1) {
      throw new Error('Kirilloid only reports a total for freed prisoners');
    }
    for (const unit of local.attacker.units) {
      const index = slot(attacker.tribe, unit.unitId);
      const fighting = attack.units[index] ?? 0;
      const trapped = attack.trapped[index] ?? 0;
      if (fighting + trapped !== unit.amountBefore) {
        throw new Error(
          `Kirilloid echoed different attacker counts for ${unit.unitId}`,
        );
      }
      // log.js rounds surviving troops. The separate rescue event reports how
      // many prisoners left the traps and how many of those survived.
      const survivors =
        index === 10
          ? fighting - attack.dead_heroes['3']
          : Math.round(fighting * (1 - attack.losses[0])) + (free?.[1] ?? 0);
      compare(`attacker.${unit.unitId}.surviving`, unit.amountAfter, survivors);
      compare(
        `attacker.${unit.unitId}.imprisoned`,
        unit.amountImprisoned,
        trapped - (free?.[0] ?? 0),
      );
    }
    if (local.attacker.hero) {
      if (attack.hero_health === null) {
        throw new Error('Kirilloid omitted the attacking hero health');
      }
      compare(
        'attacker.hero.health',
        local.attacker.hero.healthAfter,
        attack.dead_heroes['3'] ? 0 : Math.round(attack.hero_health),
      );
    }
    const resolvedDefenders = [
      local.defender,
      ...local.defender.reinforcements,
    ];
    for (const army of resolvedDefenders) {
      const raceId = race[army.tribe];
      const amounts = Array.isArray(defense.units)
        ? defense.units[raceId]
        : defense.units[String(raceId)];
      for (const unit of army.units) {
        const fighting = amounts?.[slot(army.tribe, unit.unitId)];
        if (fighting !== unit.amountBefore) {
          throw new Error(
            `Kirilloid echoed different defender counts for ${unit.unitId}`,
          );
        }
        compare(
          `defender.${army.tribe}.${unit.unitId}.surviving`,
          unit.amountAfter,
          Math.round(fighting * (1 - attack.losses[1])),
        );
      }
    }

    const localWall = local.siegeResults.find(({ fieldId }) => fieldId === 40);
    const localBuildings = local.siegeResults.filter(
      ({ fieldId }) => fieldId !== 40,
    );
    const wall = {
      levelBefore: wallLevel,
      local: localWall?.levelAfter ?? null,
      kirilloid: info?.wall?.[1] ?? null,
    };
    compare(
      'siege.wall.levelBefore',
      localWall?.levelBefore ?? null,
      info?.wall?.[0] ?? null,
    );
    compare('siege.wall.levelAfter', wall.local, wall.kirilloid);

    const buildings = Array.from(
      {
        length: Math.max(
          catapultTargets?.length ?? 0,
          localBuildings.length,
          (info?.bl?.length ?? 0) / 2,
        ),
      },
      (_, index) => {
        const target = catapultTargets?.[index];
        const damage = {
          buildingId: target?.buildingId ?? null,
          levelBefore: target?.level ?? null,
          local: localBuildings[index]?.levelAfter ?? null,
          kirilloid: info?.bl?.[2 * index + 1] ?? null,
        };
        compare(
          `siege.building.${index + 1}.levelBefore`,
          localBuildings[index]?.levelBefore ?? null,
          info?.bl?.[2 * index] ?? null,
        );
        compare(
          `siege.building.${index + 1}.levelAfter`,
          damage.local,
          damage.kirilloid,
        );
        return damage;
      },
    );

    return {
      differences,
      siege: { wall, buildings },
      reference: {
        losses: attack.losses,
        warningMask: events.find((event) => event.type === 'warns')?.mask,
        logId: events.find((event) => event.type === 'link')?.id,
      },
    };
  };
}

const { values } = parseArgs({
  options: {
    group: { type: 'string', multiple: true },
    report: { type: 'string' },
  },
});
const server = await createServer({
  configFile: false,
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
});
try {
  const engine = (await server.ssrLoadModule(
    '/packages/api/src/combat-engine.ts',
  )) as { resolveCombat: typeof resolveCombat };
  const assets = (await server.ssrLoadModule(
    '/packages/game-assets/src/utils/units.ts',
  )) as { getUnitsByTribe: typeof getUnitsByTribe };
  const compare = makeReferenceRunner(assets.getUnitsByTribe);
  const allScenarios = makeScenarios(assets.getUnitsByTribe);
  const groups = values.group ?? [];
  for (const group of groups) {
    if (!allScenarios.some((scenario) => scenario.group === group)) {
      throw new Error(`Unknown scenario group: ${group}`);
    }
  }
  const scenarios = groups.length
    ? allScenarios.filter(({ group }) => groups.includes(group))
    : allScenarios;
  type Comparison = Awaited<ReturnType<typeof compare>>;
  const results: (Scenario & (Comparison | { error: string }))[] = [];
  for (const scenario of scenarios) {
    try {
      const comparison = await compare(
        scenario.input,
        engine.resolveCombat(scenario.input),
      );
      results.push({ ...scenario, ...comparison });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      results.push({ ...scenario, error: message });
      if (
        results.length === 3 &&
        results.every((result) => 'error' in result && result.error === message)
      ) {
        break;
      }
    }
  }

  const matched = results.filter(
    (result) => 'differences' in result && result.differences.length === 0,
  ).length;
  const mismatched = results.filter(
    (result) => 'differences' in result && result.differences.length > 0,
  ).length;
  const errors = results.length - matched - mismatched;
  const summary = {
    planned: scenarios.length,
    compared: matched + mismatched,
    matched,
    mismatched,
    errors,
  };
  if (values.report) {
    await writeFile(
      values.report,
      `${JSON.stringify(
        { simulator, rules: 'T4.6 1x', summary, results },
        null,
        2,
      )}\n`,
    );
  }
  for (const result of results) {
    if ('error' in result) {
      console.error(`${result.id} - ${result.error}`);
    } else if (result.differences.length) {
      console.log(
        `${result.id} - ${result.differences.map(({ field, local, kirilloid }) => `${field} ${local} vs ${kirilloid}`).join(', ')}`,
      );
    }
  }
  console.log(
    `T4.6 1x - ${summary.compared}/${summary.planned} compared, ${matched} matched, ${mismatched} differed, ${errors} errors`,
  );
  process.exitCode =
    errors || summary.compared !== summary.planned ? 2 : mismatched ? 1 : 0;
} finally {
  await server.close();
}
