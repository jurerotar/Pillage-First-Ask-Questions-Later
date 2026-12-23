import { expect, test } from 'vitest';
import { z } from 'zod';
import {
  getTestVillage,
  prepareTestDatabase,
} from '@pillage-first/api/testing';
import { createTroopTrainingEventMock } from '@pillage-first/mocks/event';
import { insertEvents } from '../../../utils/insert-events';

test('deleting training events increments the same history entry for a batch and unit', async () => {
  using database = await prepareTestDatabase();

  const { id: villageId } = getTestVillage(database);
  const batchId = 'batch-history-test';
  const unitId = 'LEGIONNAIRE';

  for (const amount of [1, 2]) {
    const event = createTroopTrainingEventMock({
      villageId,
      batchId,
      unitId,
      startsAt: amount * 100,
      duration: 100,
    });
    insertEvents(database, [event]);

    database.exec({
      sql: "DELETE FROM events WHERE type = 'troopTraining' AND json_extract(meta, '$.batchId') = $batch_id",
      bind: { $batch_id: batchId },
    });

    expect(
      database.selectValues({
        sql: 'SELECT amount FROM unit_training_history WHERE batch_id = $batch_id AND unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id)',
        bind: { $batch_id: batchId, $unit_id: unitId },
        schema: z.number(),
      }),
    ).toStrictEqual([amount]);
  }
});
