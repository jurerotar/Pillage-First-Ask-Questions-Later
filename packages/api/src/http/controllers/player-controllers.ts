import { z } from 'zod';
import {
  currentPlayerSchema,
  playerVillageListingDtoSchema,
  playerVillageWithPopulationDtoSchema,
  sentReinforcementDtoSchema,
  villageTroopDtoSchema,
  villageUnitCountDtoSchema,
  woundedTroopDtoSchema,
} from '@pillage-first/types/dtos/player';
import { playerSchema } from '@pillage-first/types/models/player';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import {
  type TroopAmounts,
  troopEntries,
} from '@pillage-first/types/models/troop';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { isAnimalTroop } from '@pillage-first/utils/guards/troop';
import {
  selectPlayerByIdQuery,
  selectPlayerBySlugQuery,
  selectPlayerVillageListingQuery,
  selectPlayerVillagesWithPopulationQuery,
  selectReinforcementVillageQuery,
  selectSentReinforcementsByTileQuery,
  selectStationedTroopsByTileQuery,
  selectVillageUnitCountQuery,
  selectWoundedTroopsByVillageQuery,
  updateVillageNameQuery,
} from '../../queries/player-queries';
import { createEvents } from '../../utils/create-event';
import { relocateHero } from '../../utils/hero';
import {
  moveStationedTroops,
  moveTroopWheatConsumption,
  removeStationedTroops,
  returnStationedTroops,
} from '../../utils/reinforcements';
import { materializeWoundedTroopsAt } from '../../utils/troops';
import { createController } from '../controller';
import {
  mapPlayerVillageListing,
  mapPlayerVillageWithPopulation,
  mapSentReinforcements,
  mapVillageTroop,
  mapVillageUnitCount,
  mapWoundedTroop,
} from './mappers/player-mapper';
import {
  getPlayerVillagesWithPopulationSchema,
  getSentReinforcementsByTileSchema,
  getStationedTroopsByTileSchema,
  getVillagesByPlayerSchema,
  getVillageUnitCountSchema,
  getWoundedTroopsByVillageSchema,
  reinforcementVillageRowSchema,
  relocateReinforcementsSchema,
  relocateSentReinforcementsSchema,
  returnReinforcementsSchema,
  returnSentReinforcementsSchema,
} from './schemas/player-schemas';

export const getMe = createController('/me', {
  summary: 'Get current player details',
  response: currentPlayerSchema,
})(({ database, context: { playerId } }) => {
  return database.selectObject({
    sql: selectPlayerByIdQuery,
    bind: { $player_id: playerId },
    schema: currentPlayerSchema,
  })!;
});

export const getPlayerVillageListing = createController('/me/villages', {
  summary: 'Get player village listing',
  response: z.array(playerVillageListingDtoSchema),
})(({ database, context: { playerId } }) => {
  const rows = database.selectObjects({
    sql: selectPlayerVillageListingQuery,
    bind: { $player_id: playerId },
    schema: getVillagesByPlayerSchema,
  });

  return rows.map(mapPlayerVillageListing);
});

export const getPlayerVillagesWithPopulation = createController(
  '/players/:playerId/villages',
  {
    summary: 'Get player villages with population',
    requestParams: {
      path: z.strictObject({
        playerId: z.coerce.number(),
      }),
    },
    response: z.array(playerVillageWithPopulationDtoSchema),
  },
)(({ database, path: { playerId } }) => {
  const rows = database.selectObjects({
    sql: selectPlayerVillagesWithPopulationQuery,
    bind: { $player_id: playerId },
    schema: getPlayerVillagesWithPopulationSchema,
  });

  return rows.map(mapPlayerVillageWithPopulation);
});

export const getStationedTroopsByTile = createController(
  '/tiles/:tileId/stationed-troops',
  {
    summary: 'Get stationed troops by tile',
    requestParams: {
      path: z.strictObject({
        tileId: z.coerce.number().pipe(tileIdSchema),
      }),
    },
    response: z.array(villageTroopDtoSchema),
  },
)(({ database, path: { tileId } }) => {
  const rows = database.selectObjects({
    sql: selectStationedTroopsByTileQuery,
    bind: { $tile_id: tileId },
    schema: getStationedTroopsByTileSchema,
  });

  return rows.map(mapVillageTroop);
});

export const getVillageUnitCount = createController(
  '/villages/:villageId/units/:unitId/counts',
  {
    summary: 'Get counts for a unit originating from a village',
    requestParams: {
      path: z.strictObject({
        villageId: z.coerce.number(),
        unitId: unitIdSchema,
      }),
    },
    response: villageUnitCountDtoSchema,
  },
)(({ database, path: { villageId, unitId } }) => {
  const row = database.selectObject({
    sql: selectVillageUnitCountQuery,
    bind: { $village_id: villageId, $unit_id: unitId },
    schema: getVillageUnitCountSchema,
  })!;

  return mapVillageUnitCount(row);
});

export const getWoundedTroopsByVillage = createController(
  '/villages/:villageId/wounded-troops',
  {
    summary: 'Get wounded troops by village',
    requestParams: {
      path: z.strictObject({
        villageId: z.coerce.number(),
      }),
    },
    response: z.array(woundedTroopDtoSchema),
  },
)(({ database, path: { villageId } }) => {
  materializeWoundedTroopsAt(database, villageId, Date.now());

  const rows = database.selectObjects({
    sql: selectWoundedTroopsByVillageQuery,
    bind: { $village_id: villageId },
    schema: getWoundedTroopsByVillageSchema,
  });

  return rows.map(mapWoundedTroop);
});

export const renameVillage = createController('/villages/:villageId', 'patch', {
  summary: 'Rename village',
  requestParams: {
    path: z.strictObject({
      villageId: z.coerce.number(),
    }),
  },
  requestBody: z.strictObject({
    name: z.string(),
  }),
})(({ database, path: { villageId }, body: { name } }) => {
  database.exec({
    sql: updateVillageNameQuery,
    bind: { $name: name, $village_id: villageId },
  });
});

export const getPlayerBySlug = createController('/players/:playerSlug', {
  summary: 'Get player by slug',
  requestParams: {
    path: z.strictObject({
      playerSlug: playerSchema.shape.slug,
    }),
  },
  response: playerSchema.nullable(),
})(({ database, path: { playerSlug } }) => {
  return (
    database.selectObject({
      sql: selectPlayerBySlugQuery,
      bind: { $player_slug: playerSlug },
      schema: playerSchema,
    }) ?? null
  );
});

export const getSentReinforcementsByTile = createController(
  '/tiles/:tileId/sent-reinforcements',
  {
    summary: 'Get sent reinforcements by tile',
    requestParams: {
      path: z.strictObject({
        tileId: z.coerce.number().pipe(tileIdSchema),
      }),
    },
    response: z.array(sentReinforcementDtoSchema),
  },
)(({ database, path: { tileId } }) => {
  const rows = database.selectObjects({
    sql: selectSentReinforcementsByTileQuery,
    bind: { $tile_id: tileId },
    schema: getSentReinforcementsByTileSchema,
  });

  return mapSentReinforcements(rows);
});

const getReinforcementVillage = (
  database: DbFacade,
  currentTileId: number,
  otherTileId: number,
) =>
  database.selectObject({
    sql: selectReinforcementVillageQuery,
    bind: { $current_tile_id: currentTileId, $other_tile_id: otherTileId },
    schema: reinforcementVillageRowSchema,
  })!;

export const relocateReinforcements = createController(
  '/tiles/:tileId/relocate-reinforcements',
  'post',
  {
    summary: 'Relocate reinforcements to the current village',
    requestParams: {
      path: z.strictObject({
        tileId: z.coerce.number().pipe(tileIdSchema),
      }),
    },
    requestBody: relocateReinforcementsSchema,
  },
)(({ database, path: { tileId }, body: { sourceTileId, troops } }) => {
  database.transaction((db) => {
    const {
      currentVillageId,
      otherTileType: sourceTileType,
      otherVillageId: sourceVillageId,
      sameOwner,
    } = getReinforcementVillage(db, tileId, sourceTileId);

    if (sourceTileType === 'oasis') {
      throw new Error('Reinforcements from oases cannot be relocated');
    }

    if (sourceVillageId === null) {
      throw new Error('Source village not found');
    }

    if (!sameOwner) {
      throw new Error(
        'Reinforcements can only be relocated between villages of the same player',
      );
    }

    moveStationedTroops(
      db,
      troops,
      { tileId, sourceTileId },
      { tileId, sourceTileId: tileId },
    );

    if (troops.HERO !== undefined) {
      relocateHero(db, sourceVillageId, currentVillageId, Date.now());
    }
  });
});

export const returnReinforcements = createController(
  '/tiles/:tileId/return-reinforcements',
  'post',
  {
    summary: 'Return reinforcements to their source village',
    requestParams: {
      path: z.strictObject({
        tileId: z.coerce.number().pipe(tileIdSchema),
      }),
    },
    requestBody: returnReinforcementsSchema,
  },
)(({ database, path: { tileId }, body: { sourceTileId, troops } }) => {
  database.transaction((db) => {
    const { otherVillageId: sourceVillageId } = getReinforcementVillage(
      db,
      tileId,
      sourceTileId,
    );

    const animalTroops: TroopAmounts = {};
    const returningTroops: TroopAmounts = {};

    for (const [unitId, amount] of troopEntries(troops)) {
      const group = isAnimalTroop({ unitId }) ? animalTroops : returningTroops;
      group[unitId] = amount;
    }

    if (Object.keys(animalTroops).length > 0) {
      removeStationedTroops(db, animalTroops, {
        tileId,
        sourceTileId,
      });
    }

    if (Object.keys(returningTroops).length === 0) {
      return;
    }

    if (sourceVillageId === null) {
      throw new Error('Source village not found');
    }

    const now = Date.now();

    returnStationedTroops(
      createEvents,
      db,
      tileId,
      sourceTileId,
      returningTroops,
      now,
    );

    moveTroopWheatConsumption(db, returningTroops, tileId, sourceTileId, now);
  });
});

export const returnSentReinforcements = createController(
  '/tiles/:tileId/return-sent-reinforcements',
  'post',
  {
    summary: 'Return sent reinforcements to the current village',
    requestParams: {
      path: z.strictObject({
        tileId: z.coerce.number().pipe(tileIdSchema),
      }),
    },
    requestBody: returnSentReinforcementsSchema,
  },
)(({ database, path: { tileId }, body: { stationedTileId, troops } }) => {
  database.transaction((db) => {
    const {
      otherTileType: stationedTileType,
      otherVillageId: stationedVillageId,
    } = getReinforcementVillage(db, tileId, stationedTileId);

    if (stationedVillageId === null) {
      throw new Error('Stationed tile not found');
    }

    const now = Date.now();

    returnStationedTroops(
      createEvents,
      db,
      stationedTileId,
      tileId,
      troops,
      now,
    );

    if (stationedTileType !== 'oasis') {
      moveTroopWheatConsumption(db, troops, stationedTileId, tileId, now);
    }
  });
});

export const relocateSentReinforcements = createController(
  '/tiles/:tileId/relocate-sent-reinforcements',
  'post',
  {
    summary: 'Relocate sent reinforcements to their stationed village',
    requestParams: {
      path: z.strictObject({
        tileId: z.coerce.number().pipe(tileIdSchema),
      }),
    },
    requestBody: relocateSentReinforcementsSchema,
  },
)(({ database, path: { tileId }, body: { stationedTileId, troops } }) => {
  database.transaction((db) => {
    const {
      sameOwner,
      currentVillageId,
      otherTileType: stationedTileType,
      otherVillageId: stationedVillageId,
    } = getReinforcementVillage(db, tileId, stationedTileId);

    if (stationedVillageId === null) {
      throw new Error('Stationed village not found');
    }

    if (stationedTileType === 'oasis') {
      throw new Error('Relocations cannot be sent to oases');
    }

    if (!sameOwner) {
      throw new Error(
        'Reinforcements can only be relocated between villages of the same player',
      );
    }

    moveStationedTroops(
      db,
      troops,
      { tileId: stationedTileId, sourceTileId: tileId },
      { tileId: stationedTileId, sourceTileId: stationedTileId },
    );

    if (troops.HERO !== undefined) {
      relocateHero(db, currentVillageId, stationedVillageId, Date.now());
    }
  });
});
