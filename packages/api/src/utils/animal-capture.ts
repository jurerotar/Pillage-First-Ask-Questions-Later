import { ANIMAL_CAGE_ITEM_ID } from '@pillage-first/game-assets/utils/hunters-lodge';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { capturableAnimalSchema } from '@pillage-first/types/models/troop';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { resolveAnimalCapture } from '@pillage-first/utils/game/animal-capture';
import {
  selectCapturableOasisAnimalsQuery,
  selectEquippedAnimalCagesQuery,
} from '../queries/troop-movement-queries';
import { recordCapturedAnimals } from './hunting-history';
import { removeTroops } from './troops';
import { equippedAnimalCagesRowSchema } from './zod/troop-movement-schemas';

export const getEquippedCages = (database: DbFacade, villageId: number) => {
  return database.selectObject({
    sql: selectEquippedAnimalCagesQuery,
    bind: { $village: villageId, $item: ANIMAL_CAGE_ITEM_ID },
    schema: equippedAnimalCagesRowSchema,
  });
};

export const getCapturableAnimals = (database: DbFacade, tileId: number) => {
  return database.selectObjects({
    sql: selectCapturableOasisAnimalsQuery,
    bind: { $tile: tileId },
    schema: capturableAnimalSchema,
  });
};

const setRemainingCages = (
  database: DbFacade,
  heroId: number,
  remaining: number,
) => {
  const bind = { $hero: heroId, $item: ANIMAL_CAGE_ITEM_ID };

  if (remaining === 0) {
    database.exec({
      sql: `
        DELETE FROM hero_equipped_items
        WHERE hero_id = $hero AND slot = 'consumable' AND item_id = $item
      `,
      bind,
    });

    return;
  }

  database.exec({
    sql: `
      UPDATE hero_equipped_items SET amount = $amount
      WHERE hero_id = $hero AND slot = 'consumable' AND item_id = $item
    `,
    bind: { ...bind, $amount: remaining },
  });
};

export const captureOasisAnimals = (
  database: DbFacade,
  {
    villageId,
    targetTileId,
    resolvesAt,
  }: GameEvent<'troopMovementAnimalCapture'>,
) => {
  // The hero's equipment or the oasis may have changed since departure.
  const cages = getEquippedCages(database, villageId);

  if (!cages?.amount) {
    return null;
  }

  const animals = getCapturableAnimals(database, targetTileId);

  if (animals.length === 0) {
    return null;
  }

  const capture = resolveAnimalCapture(animals, cages.amount);

  removeTroops(database, targetTileId, targetTileId, capture.animals);
  setRemainingCages(database, cages.id, capture.remaining);
  recordCapturedAnimals(database, capture.animals, cages.playerId, resolvesAt);

  return capture;
};
