import { expect, test } from 'vitest';
import { z } from 'zod';
import { prepareTestDatabase } from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { recordCapturedAnimals } from '../hunting-history';

test('adds catches to existing lifetime totals for each animal kind', async () => {
  using database = await prepareTestDatabase();

  recordCapturedAnimals(database, { RAT: 2 }, PLAYER_ID, 1000);
  recordCapturedAnimals(database, { RAT: 3, SPIDER: 1 }, PLAYER_ID, 2000);

  const totals = database.selectObjects({
    sql: `
      SELECT ui.unit, h.amount
      FROM hunting_capture_history h
      JOIN unit_ids ui ON ui.id = h.unit_id
      WHERE h.player_id = $player_id
      ORDER BY ui.unit
    `,
    bind: { $player_id: PLAYER_ID },
    schema: z.strictObject({ unit: z.string(), amount: z.number() }),
  });

  expect(totals).toStrictEqual([
    { unit: 'RAT', amount: 5 },
    { unit: 'SPIDER', amount: 1 },
  ]);
});

test('one capture completes milestones for multiple animals and preserves earlier completions', async () => {
  using database = await prepareTestDatabase();
  recordCapturedAnimals(database, { RAT: 1 }, PLAYER_ID, 1000);
  recordCapturedAnimals(database, { RAT: 2, SPIDER: 1 }, PLAYER_ID, 2000);
  const quests = database.selectObjects({
    sql: `SELECT quest_id, completed_at FROM quests
 WHERE player_id=$player_id AND village_id IS NULL
 AND quest_id IN ('captureAnimalCountById-RAT-1','captureAnimalCountById-RAT-3','captureAnimalCountById-SPIDER-1','captureAnimalCountById-SPIDER-3')
 ORDER BY quest_id`,
    bind: { $player_id: PLAYER_ID },
    schema: z.strictObject({
      quest_id: z.string(),
      completed_at: z.number().nullable(),
    }),
  });
  expect(quests).toStrictEqual([
    { quest_id: 'captureAnimalCountById-RAT-1', completed_at: 1000 },
    { quest_id: 'captureAnimalCountById-RAT-3', completed_at: 2000 },
    { quest_id: 'captureAnimalCountById-SPIDER-1', completed_at: 2000 },
    { quest_id: 'captureAnimalCountById-SPIDER-3', completed_at: null },
  ]);
});
