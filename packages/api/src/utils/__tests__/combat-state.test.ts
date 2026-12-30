import { expect, test } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  getTestVillage,
  prepareTestDatabase,
  setTestIdleTroops,
} from '@pillage-first/api/testing';
import {
  createTroopMovementAttackEventMock,
  createTroopMovementRaidEventMock,
} from '@pillage-first/mocks/event';
import { combatInputSchema } from '@pillage-first/types/models/combat';
import { setTestBuildingLevel } from '../../db/testing';
import { resolveCombat } from '../combat-engine';
import { getCombatContext, getCombatParticipants } from '../combat-state';
import { getVillageTileId } from '../village';

test('builds an attack with smithy levels, defenses and separate reinforcements', async () => {
  using database = await prepareTestDatabase();

  const originTileId = getVillageTileId(database, 1);
  const targetTileId = getVillageTileId(database, 2);
  const sourceTileId = getVillageTileId(database, 3);

  database.exec({
    sql: 'DELETE FROM troops WHERE tile_id = $target',
    bind: { $target: targetTileId },
  });

  database.exec({
    sql: `
      INSERT INTO unit_improvements (player_id, unit_id, level)
      SELECT player_id, unit_ids.id, 4 FROM villages CROSS JOIN unit_ids
      WHERE villages.id = 1 AND unit = 'LEGIONNAIRE'
      ON CONFLICT(player_id, unit_id) DO UPDATE SET level = 4;
    `,
  });

  for (const source of [targetTileId, sourceTileId]) {
    database.exec({
      sql: `
        INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
        SELECT $target, $source, id, 10 FROM unit_ids WHERE unit = 'LEGIONNAIRE';
      `,
      bind: { $target: targetTileId, $source: source },
    });
  }

  setTestBuildingLevel(database, 2, 'ROMAN_WALL', 5, 40);

  const event = createTroopMovementAttackEventMock({
    villageId: 1,
    originTileId,
    targetTileId,
    troops: { LEGIONNAIRE: 20 },
  });

  const input = combatInputSchema.parse(
    getCombatContext(database, event).input,
  );

  expect(input.combatMode).toBe('attack');
  expect(input.attacker.heroStats).toBeNull();
  expect(input.defender.heroStats).toBeNull();
  expect(input.defender.reinforcements[0].heroStats).toBeNull();
  expect(input.attacker.troops).toEqual([
    { unitId: 'LEGIONNAIRE', amount: 20, smithyImprovementLevel: 4 },
  ]);
  expect(input.defender.village.wallLevel).toBe(5);
  expect(input.defender.reinforcements[0].id).toBe(String(sourceTileId));

  const { defender } = resolveCombat(input);

  expect(defender.units[0].amountBefore).toBe(10);
  expect(defender.reinforcements[0].units[0].amountBefore).toBe(10);
});

test('builds an oasis raid with hero health at arrival and no village defenses', async () => {
  using database = await prepareTestDatabase();

  const originTileId = getVillageTileId(database, 1);
  const targetTileId = database.selectValue({
    sql: 'SELECT tile_id FROM oasis WHERE village_id IS NULL LIMIT 1',
    schema: z.number(),
  })!;

  const event = createTroopMovementRaidEventMock({
    villageId: 1,
    originTileId,
    targetTileId,
    startsAt: 5000,
    duration: 500,
    troops: { HERO: 1 },
  });

  database.exec({
    sql: `
      UPDATE heroes SET health = 70, next_health_regeneration_at = $arrival
      WHERE player_id = (SELECT player_id FROM villages WHERE id = 1);
    `,
    bind: { $arrival: event.resolvesAt },
  });

  const input = combatInputSchema.parse(
    getCombatContext(database, event).input,
  );

  const { defender } = getCombatParticipants(database, event);

  expect(defender).toMatchObject({ tileId: targetTileId, ownerId: null });
  expect(input.combatMode).toBe('raid');
  expect(input.defender).toMatchObject({
    tribe: 'nature',
    village: { wallLevel: 0, residenceLevel: 0, stonemasonLevel: 0 },
  });

  expect(resolveCombat(input).attacker.hero?.healthBefore).toBe(71);

  expect(
    database.selectValue({
      sql: 'SELECT health FROM heroes WHERE village_id = 1',
      schema: z.number(),
    }),
  ).toBe(70);
});

test('rejects multiple participating heroes owned by the same player', async () => {
  using database = await prepareTestDatabase();

  const origin = getTestVillage(database);
  const target = createTestVillage(database, 'Second village');

  setTestIdleTroops(database, 'HERO', 1, target.tileId);

  const event = createTroopMovementAttackEventMock({
    villageId: origin.id,
    originTileId: origin.tileId,
    targetTileId: target.tileId,
    troops: { HERO: 1 },
  });

  expect(() => getCombatContext(database, event).input).toThrow(
    'A player can have at most one participating hero',
  );
});
