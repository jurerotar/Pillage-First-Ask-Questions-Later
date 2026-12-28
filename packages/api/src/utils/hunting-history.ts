import { z } from 'zod';
import type { TroopAmounts } from '@pillage-first/types/models/troop';
import { natureUnitIdSchema } from '@pillage-first/types/models/unit';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { insertHuntingCaptureHistoryQuery } from '../queries/animal-capture-queries';
import { assessCaptureAnimalQuestCompletion } from './quests';

const capturedAnimalsSchema = z.partialRecord(
  natureUnitIdSchema,
  z.int().positive(),
);

export const recordCapturedAnimals = (
  database: DbFacade,
  animals: TroopAmounts,
  playerId: number,
  timestamp: number,
): void => {
  const amounts = JSON.stringify(capturedAnimalsSchema.parse(animals));

  database.exec({
    sql: insertHuntingCaptureHistoryQuery,
    bind: {
      $player_id: playerId,
      $amounts: amounts,
    },
  });

  assessCaptureAnimalQuestCompletion(database, amounts, timestamp, playerId);
};
