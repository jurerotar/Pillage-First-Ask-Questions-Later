import { wallDefenceByTribe } from '@pillage-first/game-assets/buildings';
import { getBuildingDefinition } from '@pillage-first/game-assets/utils/buildings';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import type { BattleUnit } from '@pillage-first/types/models/battle';
import type {
  CombatInput,
  CombatParticipant,
  CombatResult,
} from '@pillage-first/types/models/combat';
import {
  addCombatUnitStatistics,
  applyCombatEffects,
  type CombatEffects,
  calculateCombatLossRates,
  calculateRamPower,
  calculateTroopStrength,
  getBuildingDefence,
  getEffectiveWallLevel,
} from '@pillage-first/utils/game/combat';

type BattleEffects = {
  attacker?: CombatEffects;

  // Defender effects apply at the battle site, including to reinforcements.
  defender?: CombatEffects;
  reinforcements?: ReadonlyMap<string, CombatEffects>;
};

const prepareTroops = ({ troops }: CombatParticipant, trapCount = 0) => {
  let count = 0;

  for (const { amount } of troops) {
    count += amount;
  }

  const traps = Math.min(trapCount, count);
  let processed = 0;
  let trapped = 0;

  const units = troops.map(({ unitId, amount, smithyImprovementLevel }) => {
    const definition = getUnitDefinition(unitId);
    processed += amount;

    // Allocate traps proportionally, rounding cumulative counts to use every trap.
    const cumulativeTrapped =
      traps > 0 ? Math.round((processed / count) * traps) : 0;
    const amountImprisoned = cumulativeTrapped - trapped;
    trapped = cumulativeTrapped;

    return {
      definition,
      smithyImprovementLevel,
      amount,
      amountImprisoned,
      fighting: amount - amountImprisoned,
    };
  });

  return { units, fightingCount: count - traps, traps };
};

type PreparedTroops = ReturnType<typeof prepareTroops>['units'];

const resolveParticipant = (
  { tribe, heroStats }: CombatParticipant,
  troops: PreparedTroops,
  lossRate: number,
): CombatResult['attacker'] => {
  const heroTroop = troops.find(
    ({ definition, amount }) => definition.id === 'HERO' && amount > 0,
  );
  const damage = Math.max(
    0,
    Math.round(lossRate * 100) - heroStats.damageReduction,
  );
  const hero: CombatResult['attacker']['hero'] = heroTroop
    ? {
        healthBefore: heroStats.health,
        healthAfter:
          heroTroop.fighting === 0
            ? heroStats.health
            : lossRate === 1 || damage >= 90
              ? 0
              : Math.max(0, heroStats.health - damage),
        experienceGained: 0,
        consumables: [],
      }
    : null;

  const units: BattleUnit[] = troops.map(
    ({ definition, amount, amountImprisoned, fighting }) => {
      const { id } = definition;

      return {
        unitId: id,
        amountBefore: amount,
        amountAfter:
          id === 'HERO' && hero
            ? hero.healthAfter > 0
              ? fighting
              : 0
            : fighting - Math.round(fighting * lossRate),
        amountImprisoned,
        amountHospitalized: 0,
        amountBandaged: 0,
        amountConsumed: 0,
      };
    },
  );

  return { tribe, hero, units };
};

const calculateParticipantStatistics = (
  units: readonly BattleUnit[],
  troops: PreparedTroops,
) => {
  const statistics = { supplyBefore: 0, supplyLost: 0, resourcesLost: 0 };

  for (let index = 0; index < units.length; index += 1) {
    addCombatUnitStatistics(statistics, units[index], troops[index].definition);
  }

  return statistics;
};

export const resolveCombat = (
  { combatMode, attacker, defender }: CombatInput,
  effects: BattleEffects = {},
): CombatResult => {
  const attackingTroops = prepareTroops(
    attacker,
    defender.tribe === 'gauls' ? defender.village.trapCount : 0,
  );
  const defenders = [defender, ...defender.reinforcements];
  const defendingTroops = defenders.map((participant) =>
    prepareTroops(participant),
  );

  const { infantry, cavalry } = calculateTroopStrength(
    attackingTroops.units,
    attacker.heroStats,
    'attacker',
  );
  const troopAttack = infantry + cavalry;
  const cavalryShare =
    troopAttack > 0 ? Math.round((cavalry / troopAttack) * 10_000) / 10_000 : 0;

  const natarianBonus =
    defender.tribe === 'natars' &&
    attackingTroops.units.some(
      ({ definition, fighting }) => definition.id === 'HERO' && fighting > 0,
    )
      ? attacker.heroStats.natarianAttackBonus
      : 0;
  const attack = attackingTroops.fightingCount
    ? applyCombatEffects(troopAttack, 'attack', effects.attacker) *
      (1 + natarianBonus / 100) *
      (1 + attacker.village.breweryLevel / 100)
    : 0;

  let infantryDefence = 0;
  let cavalryDefence = 0;
  let unitCount = attackingTroops.fightingCount;

  for (const [index, participant] of defenders.entries()) {
    const troops = defendingTroops[index];
    const strength = calculateTroopStrength(
      troops.units,
      participant.heroStats,
      'defender',
    );
    const reinforcement = defender.reinforcements[index - 1];
    const context =
      reinforcement && effects.reinforcements?.get(reinforcement.id);

    infantryDefence += applyCombatEffects(
      applyCombatEffects(strength.infantry, 'infantryDefence', context),
      'defence',
      context,
    );
    cavalryDefence += applyCombatEffects(
      applyCombatEffects(strength.cavalry, 'cavalryDefence', context),
      'defence',
      context,
    );
    unitCount += troops.fightingCount;
  }

  const { wallLevel, residenceLevel, stonemasonLevel = 0 } = defender.village;
  const defenceAtWallLevel = (effectiveWallLevel: number) => {
    const { flatDefence, wallMultiplier } = getBuildingDefence(
      defender.tribe,
      wallLevel,
      residenceLevel,
      effectiveWallLevel,
    );

    const staticDefence = flatDefence + 10;
    const infantry = applyCombatEffects(
      infantryDefence + staticDefence,
      'infantryDefence',
      effects.defender,
    );
    const cavalry = applyCombatEffects(
      cavalryDefence + staticDefence,
      'cavalryDefence',
      effects.defender,
    );
    const weightedDefence = infantry + (cavalry - infantry) * cavalryShare;

    return (
      applyCombatEffects(
        applyCombatEffects(weightedDefence, 'defence', effects.defender),
        'defenceBonus',
        effects.defender,
      ) * wallMultiplier
    );
  };

  const originalDefence = defenceAtWallLevel(wallLevel);
  const ramPower =
    combatMode === 'attack' && wallLevel > 0
      ? calculateRamPower(attackingTroops.units)
      : 0;
  let defence = originalDefence;

  if (ramPower > 0) {
    const stonemasonDurability =
      getBuildingDefinition('STONEMASON')
        .effects(defender.tribe)
        .find(({ effectId }) => effectId === 'buildingDurability')
        ?.valuesPerLevel[stonemasonLevel] ?? 1;

    const buildingDurability = Math.max(
      1,
      applyCombatEffects(
        stonemasonDurability,
        'buildingDurability',
        effects.defender,
      ),
    );
    const durability =
      wallDefenceByTribe[defender.tribe].durability * buildingDurability;
    const effectiveLevel = getEffectiveWallLevel(
      wallLevel,
      durability,
      ramPower,
      attack,
      originalDefence,
    );
    defence =
      effectiveLevel === wallLevel
        ? originalDefence
        : defenceAtWallLevel(effectiveLevel);
  }

  const lossRates =
    attackingTroops.fightingCount === 0
      ? { attacker: 0, defender: 0 }
      : calculateCombatLossRates(
          combatMode,
          Math.round(attack),
          Math.round(defence),
          unitCount,
        );

  const attackerLossRate =
    attackingTroops.fightingCount === 1 &&
    attack < 83 &&
    defender.tribe !== 'nature'
      ? 1
      : lossRates.attacker;

  const resolvedAttacker = resolveParticipant(
    attacker,
    attackingTroops.units,
    attackerLossRate,
  );

  const trapsDestroyed =
    combatMode === 'attack' &&
    lossRates.defender === 1 &&
    resolvedAttacker.units.some(({ amountAfter }) => amountAfter > 0)
      ? attackingTroops.traps
      : 0;

  if (trapsDestroyed > 0) {
    for (const unit of resolvedAttacker.units) {
      unit.amountAfter +=
        unit.amountImprisoned - Math.floor(unit.amountImprisoned / 4);
      unit.amountImprisoned = 0;
    }
  }

  const resolvedDefenders = defenders.map((participant, index) =>
    resolveParticipant(
      participant,
      defendingTroops[index].units,
      lossRates.defender,
    ),
  );

  const attackerStatistics = calculateParticipantStatistics(
    resolvedAttacker.units,
    attackingTroops.units,
  );
  const statisticsByDefender = resolvedDefenders.map(({ units }, index) =>
    calculateParticipantStatistics(units, defendingTroops[index].units),
  );

  const defenderStatistics = {
    supplyBefore: 0,
    supplyLost: 0,
    resourcesLost: 0,
  };

  for (const statistics of statisticsByDefender) {
    defenderStatistics.supplyBefore += statistics.supplyBefore;
    defenderStatistics.supplyLost += statistics.supplyLost;
    defenderStatistics.resourcesLost += statistics.resourcesLost;
  }

  if (
    resolvedAttacker.hero &&
    attackingTroops.units.some(
      ({ definition, fighting }) => definition.id === 'HERO' && fighting > 0,
    )
  ) {
    resolvedAttacker.hero.experienceGained = Math.round(
      defenderStatistics.supplyLost *
        (1 + attacker.heroStats.experienceModifier / 100),
    );
  }

  for (const [index, { hero }] of resolvedDefenders.entries()) {
    if (hero && defenderStatistics.supplyBefore > 0) {
      const { supplyBefore } = statisticsByDefender[index];

      hero.experienceGained = Math.round(
        attackerStatistics.supplyLost *
          (supplyBefore / defenderStatistics.supplyBefore) *
          (1 + defenders[index].heroStats.experienceModifier / 100),
      );
    }
  }

  let totalCarryCapacity = 0;

  for (let index = 0; index < resolvedAttacker.units.length; index += 1) {
    totalCarryCapacity +=
      resolvedAttacker.units[index].amountAfter *
      attackingTroops.units[index].definition.unitCarryCapacity;
  }

  return {
    attacker: resolvedAttacker,
    defender: {
      ...resolvedDefenders[0],
      reinforcements: defender.reinforcements.map(({ id }, index) => ({
        id,
        ...resolvedDefenders[index + 1],
      })),
    },
    outcome: {
      loot: [0, 0, 0, 0],
      totalCarryCapacity,
      loyaltyBefore: null,
      loyaltyAfter: null,
      conquest: null,
      villageDestroyed: false,
      trapsDestroyed,
      rescuedUnits: [],
      capturedAnimals: [],
      stolenItems: [],
    },
    siegeResults: [],
    statistics: {
      attacker: { ...attackerStatistics, points: Math.round(attack) },
      defender: { ...defenderStatistics, points: Math.round(defence) },
    },
  };
};
