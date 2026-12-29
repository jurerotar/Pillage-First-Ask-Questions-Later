import { expect, test } from 'vitest';
import { z } from 'zod';
import { prepareTestDatabase } from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { assessBattleQuestCompletion } from '../../../../utils/quests';

test('completes overall and per-unit battle quests at their own casualty milestones', async () => {
  using database = await prepareTestDatabase();

  const otherPlayerId = database.selectValue({
    sql: 'SELECT id FROM players WHERE id <> $player_id LIMIT 1;',
    bind: { $player_id: PLAYER_ID },
    schema: z.int(),
  })!;

  database.exec({
    sql: "INSERT INTO quests (player_id, quest_id) VALUES ($player_id, 'killCount-10');",
    bind: { $player_id: otherPlayerId },
  });

  const getCompletion = (questId: string, playerId = PLAYER_ID) =>
    database.selectValue({
      sql: `
        SELECT completed_at FROM quests
        WHERE player_id = $player_id AND quest_id = $quest_id AND village_id IS NULL;
      `,
      bind: { $player_id: playerId, $quest_id: questId },
      schema: z.int().nullable(),
    });

  assessBattleQuestCompletion(database, 1, PLAYER_ID, '{}');

  expect(getCompletion('killCount-10')).toBeNull();

  database.exec({
    sql: `
      INSERT INTO enemy_casualty_totals (player_id, unit_id, amount)
      SELECT $player_id, id, CASE unit WHEN 'PHALANX' THEN 6 ELSE 4 END
      FROM unit_ids WHERE unit IN ('PHALANX', 'LEGIONNAIRE');
    `,
    bind: { $player_id: PLAYER_ID },
  });

  assessBattleQuestCompletion(
    database,
    2,
    PLAYER_ID,
    JSON.stringify({ PHALANX: 6, LEGIONNAIRE: 4 }),
  );

  expect(getCompletion('killCount-10')).toBe(2);

  expect(getCompletion('unitKillCount-PHALANX-10')).toBeNull();

  database.exec({
    sql: `
      UPDATE enemy_casualty_totals SET amount = 10
      WHERE player_id = $player_id AND unit_id = (SELECT id FROM unit_ids WHERE unit = 'PHALANX');
    `,
    bind: { $player_id: PLAYER_ID },
  });

  const casualties = JSON.stringify({ PHALANX: 4 });

  assessBattleQuestCompletion(database, 3, PLAYER_ID, casualties);
  assessBattleQuestCompletion(database, 4, PLAYER_ID, casualties);

  expect(getCompletion('killCount-10')).toBe(2);

  expect(getCompletion('unitKillCount-PHALANX-10')).toBe(3);

  expect(getCompletion('unitKillCount-LEGIONNAIRE-10')).toBeNull();

  expect(getCompletion('killCount-50')).toBeNull();

  expect(getCompletion('killCount-10', otherPlayerId)).toBeNull();
});
