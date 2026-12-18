import { z } from 'zod';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { woundedTroopDtoSchema } from '@pillage-first/types/dtos/player';
import type { TroopMovementEvent } from '@pillage-first/types/models/game-event';
import { tileIdSchema, tileTypeSchema } from '@pillage-first/types/models/tile';
import type { Troop } from '@pillage-first/types/models/troop';
import type { Unit } from '@pillage-first/types/models/unit';
import {
  nullableVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  isAdventureTroopMovementEvent,
  isAttackTroopMovementEvent,
  isFindNewVillageTroopMovementEvent,
  isOasisOccupationTroopMovementEvent,
  isRaidTroopMovementEvent,
  isReinforcementsTroopMovementEvent,
  isRelocationTroopMovementEvent,
  isReturnTroopMovementEvent,
} from '@pillage-first/utils/guards/event';
import { selectTileTroopsQuery } from '../queries/map-queries';
import {
  calculatePlayerCulturePointsAt,
  getPlayerCulturePointsRequirementContext,
} from './culture-points';
import { replenishOasisAnimals } from './oasis';
import { getVillagePlayerId } from './village';
import { coercedBooleanSchema, numberSchema } from './zod/primitive-schemas';
import { getTileTroopsSchema } from './zod/troop-schemas';

export const getTileTroopRows = (
  database: DbFacade,
  tileId: number,
  timestamp: number,
) => {
  replenishOasisAnimals(database, timestamp, tileId);

  return database.selectObjects({
    sql: selectTileTroopsQuery,
    bind: { $tile_id: tileId },
    schema: getTileTroopsSchema,
  });
};

const oasisOccupationTargetRowSchema = z.strictObject({
  is_oasis: coercedBooleanSchema,
  is_occupied_by_you: coercedBooleanSchema,
});

const oasisOccupationSlotsRowSchema = z.strictObject({
  occupiedOases: numberSchema,
  occupiedOasisSlots: numberSchema.nullable(),
});

const woundedTroopStateRowSchema = z.strictObject({
  amount: woundedTroopDtoSchema.shape.amount,
  updated_at: woundedTroopDtoSchema.shape.updatedAt,
});

const woundedTroopRowSchema = z.strictObject({
  unit_id: woundedTroopDtoSchema.shape.unitId,
  ...woundedTroopStateRowSchema.shape,
});

const troopTargetRowSchema = z.strictObject({
  tile_id: tileIdSchema,
  tile_type: tileTypeSchema,
  current_village_tile_id: villageSchema.shape.tileId,
  owning_village_id: nullableVillageIdSchema,
  is_player_target: coercedBooleanSchema.nullable(),
});

const WOUNDED_TROOP_DECAY_RATE_PER_DAY = 0.1;
const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

type WoundedTroopUpdate = {
  villageId: number;
  unitId: Unit['id'];
  amount: number;
};

export const addTroops = (database: DbFacade, troops: Troop[]) => {
  if (troops.length === 1) {
    const [troop] = troops;

    database.exec({
      sql: `
        INSERT INTO troops (
          unit_id,
          amount,
          tile_id,
          source_tile_id
        )
        VALUES (
          (SELECT id FROM unit_ids WHERE unit = $unit_id),
          $amount,
          $tile_id,
          $source_tile_id
        )
        ON CONFLICT (unit_id, tile_id, source_tile_id) DO UPDATE SET
          amount = troops.amount + EXCLUDED.amount;
      `,
      bind: {
        $unit_id: troop.unitId,
        $amount: troop.amount,
        $tile_id: troop.tileId,
        $source_tile_id: troop.sourceTileId,
      },
    });

    return;
  }

  database.exec({
    sql: `
      INSERT INTO troops (
        unit_id,
        amount,
        tile_id,
        source_tile_id
      )
      SELECT
        unit_ids.id,
        SUM(json_extract(troop.value, '$.amount')),
        json_extract(troop.value, '$.tileId'),
        json_extract(troop.value, '$.sourceTileId')
      FROM
        jsonb_each($troops) AS troop
        CROSS JOIN unit_ids
      WHERE
        unit_ids.unit = json_extract(troop.value, '$.unitId')
      GROUP BY
        unit_ids.id,
        json_extract(troop.value, '$.tileId'),
        json_extract(troop.value, '$.sourceTileId')
      ON CONFLICT (unit_id, tile_id, source_tile_id) DO UPDATE SET
        amount = troops.amount + EXCLUDED.amount;
    `,
    bind: { $troops: JSON.stringify(troops) },
  });
};

export const removeTroops = (database: DbFacade, troops: Troop[]) => {
  if (troops.length === 0) {
    return;
  }

  if (troops.length === 1) {
    const [troop] = troops;
    const bind = {
      $unit_id: troop.unitId,
      $amount: troop.amount,
      $tile_id: troop.tileId,
      $source_tile_id: troop.sourceTileId,
    };

    database.exec({
      sql: `
        DELETE FROM troops
        WHERE
          unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id)
          AND tile_id = $tile_id
          AND source_tile_id = $source_tile_id
          AND amount <= $amount;
      `,
      bind,
    });

    database.exec({
      sql: `
        UPDATE troops
        SET
          amount = amount - $amount
        WHERE
          unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id)
          AND tile_id = $tile_id
          AND source_tile_id = $source_tile_id
          AND amount > $amount;
      `,
      bind,
    });
    return;
  }

  database.exec({
    sql: `
      WITH requested_troops AS NOT MATERIALIZED (
        SELECT
          unit_ids.id AS unit_id,
          json_extract(troop.value, '$.tileId') AS tile_id,
          json_extract(troop.value, '$.sourceTileId') AS source_tile_id,
          SUM(json_extract(troop.value, '$.amount')) AS amount
        FROM
          jsonb_each($troops) AS troop
          JOIN unit_ids
            ON unit_ids.unit = json_extract(troop.value, '$.unitId')
        GROUP BY
          unit_ids.id,
          tile_id,
          source_tile_id
      )
      DELETE FROM troops
      WHERE
        id IN (
        SELECT t.id
        FROM
          requested_troops requested
          JOIN troops t ON t.unit_id = requested.unit_id
            AND t.tile_id = requested.tile_id
            AND t.source_tile_id = requested.source_tile_id
        WHERE
          t.amount <= requested.amount
        );
    `,
    bind: { $troops: JSON.stringify(troops) },
  });

  database.exec({
    sql: `
      WITH requested_troops AS (
        SELECT
          unit_ids.id AS unit_id,
          json_extract(troop.value, '$.tileId') AS tile_id,
          json_extract(troop.value, '$.sourceTileId') AS source_tile_id,
          SUM(json_extract(troop.value, '$.amount')) AS amount
        FROM
          jsonb_each($troops) AS troop
          JOIN unit_ids
            ON unit_ids.unit = json_extract(troop.value, '$.unitId')
        GROUP BY
          unit_ids.id,
          tile_id,
          source_tile_id
      )
      UPDATE troops
      SET
        amount = troops.amount - requested_troops.amount
      FROM
        requested_troops
      WHERE
        requested_troops.unit_id = troops.unit_id
        AND requested_troops.tile_id = troops.tile_id
        AND requested_troops.source_tile_id = troops.source_tile_id;
    `,
    bind: { $troops: JSON.stringify(troops) },
  });
};

const calculateWoundedTroopAmountAt = (
  amount: number,
  updatedAt: number,
  timestamp: number,
): number => {
  const elapsed = Math.max(0, timestamp - updatedAt);

  return Math.floor(
    amount *
      (1 - WOUNDED_TROOP_DECAY_RATE_PER_DAY) ** (elapsed / DAY_IN_MILLISECONDS),
  );
};

export const getWoundedTroopAmountAt = (
  database: DbFacade,
  villageId: number,
  unitId: Unit['id'],
  timestamp: number,
): number => {
  const troop = database.selectObject({
    sql: `
      SELECT
        amount,
        updated_at
      FROM
        wounded_troops
      WHERE
        village_id = $village_id
        AND unit_id = (
          SELECT id
          FROM unit_ids
          WHERE unit = $unit_id
        );
    `,
    bind: {
      $village_id: villageId,
      $unit_id: unitId,
    },
    schema: woundedTroopStateRowSchema,
  });

  if (!troop) {
    return 0;
  }

  return calculateWoundedTroopAmountAt(
    troop.amount,
    troop.updated_at,
    timestamp,
  );
};

export const materializeWoundedTroopsAt = (
  database: DbFacade,
  villageId: number,
  timestamp: number,
) => {
  const woundedTroops = database.selectObjects({
    sql: `
      SELECT
        ui.unit AS unit_id,
        wt.amount,
        wt.updated_at
      FROM
        wounded_troops wt
        JOIN unit_ids ui ON ui.id = wt.unit_id
      WHERE
        wt.village_id = $village_id;
    `,
    bind: {
      $village_id: villageId,
    },
    schema: woundedTroopRowSchema,
  });

  for (const woundedTroop of woundedTroops) {
    const elapsed = timestamp - woundedTroop.updated_at;

    if (elapsed <= 0) {
      continue;
    }

    const remainingAmount = calculateWoundedTroopAmountAt(
      woundedTroop.amount,
      woundedTroop.updated_at,
      timestamp,
    );

    if (remainingAmount <= 0) {
      database.exec({
        sql: `
          DELETE FROM wounded_troops
          WHERE
            village_id = $village_id
            AND unit_id = (
              SELECT id
              FROM
                unit_ids
              WHERE
                unit = $unit_id
            );
        `,
        bind: {
          $village_id: villageId,
          $unit_id: woundedTroop.unit_id,
        },
      });

      continue;
    }

    if (remainingAmount !== woundedTroop.amount) {
      database.exec({
        sql: `
          UPDATE wounded_troops
          SET
            amount = $amount,
            updated_at = $updated_at
          WHERE
            village_id = $village_id
            AND unit_id = (
              SELECT id
              FROM
                unit_ids
              WHERE
                unit = $unit_id
            );
        `,
        bind: {
          $amount: remainingAmount,
          $updated_at: timestamp,
          $village_id: villageId,
          $unit_id: woundedTroop.unit_id,
        },
      });
    }
  }
};

export const removeWoundedTroops = (
  database: DbFacade,
  woundedTroops: WoundedTroopUpdate[],
) => {
  if (woundedTroops.length === 0) {
    return;
  }

  if (woundedTroops.length === 1) {
    const [woundedTroop] = woundedTroops;
    const bind = {
      $village_id: woundedTroop.villageId,
      $unit_id: woundedTroop.unitId,
      $amount: woundedTroop.amount,
    };

    database.exec({
      sql: `
        DELETE FROM wounded_troops
        WHERE
          village_id = $village_id
          AND unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id)
          AND amount <= $amount;
      `,
      bind,
    });

    database.exec({
      sql: `
        UPDATE wounded_troops
        SET
          amount = amount - $amount
        WHERE
          village_id = $village_id
          AND unit_id = (SELECT id FROM unit_ids WHERE unit = $unit_id)
          AND amount > $amount;
      `,
      bind,
    });

    return;
  }

  database.exec({
    sql: `
      WITH requested_wounded_troops AS NOT MATERIALIZED (
        SELECT
          json_extract(wounded_troop.value, '$.villageId') AS village_id,
          unit_ids.id AS unit_id,
          SUM(json_extract(wounded_troop.value, '$.amount')) AS amount
        FROM
          jsonb_each($wounded_troops) AS wounded_troop
          JOIN unit_ids
            ON unit_ids.unit = json_extract(wounded_troop.value, '$.unitId')
        GROUP BY
          village_id,
          unit_ids.id
      )
      DELETE FROM wounded_troops
      WHERE (village_id, unit_id) IN (
        SELECT
          wounded.village_id,
          wounded.unit_id
        FROM
          requested_wounded_troops requested
          JOIN wounded_troops wounded
            ON wounded.village_id = requested.village_id
            AND wounded.unit_id = requested.unit_id
        WHERE
          wounded.amount <= requested.amount
      );
    `,
    bind: { $wounded_troops: JSON.stringify(woundedTroops) },
  });

  database.exec({
    sql: `
      WITH requested_wounded_troops AS (
        SELECT
          json_extract(wounded_troop.value, '$.villageId') AS village_id,
          unit_ids.id AS unit_id,
          SUM(json_extract(wounded_troop.value, '$.amount')) AS amount
        FROM
          jsonb_each($wounded_troops) AS wounded_troop
          JOIN unit_ids
            ON unit_ids.unit = json_extract(wounded_troop.value, '$.unitId')
        GROUP BY
          village_id,
          unit_ids.id
      )
      UPDATE wounded_troops
      SET
        amount = wounded_troops.amount - requested_wounded_troops.amount
      FROM
        requested_wounded_troops
      WHERE
        requested_wounded_troops.village_id = wounded_troops.village_id
        AND requested_wounded_troops.unit_id = wounded_troops.unit_id;
    `,
    bind: { $wounded_troops: JSON.stringify(woundedTroops) },
  });
};

export const validateTroopMovement = (
  database: DbFacade,
  event: Partial<TroopMovementEvent>,
  timestamp = Date.now(),
): string[] => {
  const troopMovementEvent = event as TroopMovementEvent;

  const errors: string[] = [];

  if (isReturnTroopMovementEvent(troopMovementEvent)) {
    return [];
  }

  if (isAdventureTroopMovementEvent(troopMovementEvent)) {
    const hasAvailableAdventure = database.selectValue({
      sql: `
        SELECT
          available >= 1 AS has_available_adventure
        FROM
          hero_adventures
        LIMIT 1;
      `,
      schema: coercedBooleanSchema,
    });

    if (!hasAvailableAdventure) {
      return ['Hero has no available adventures'];
    }
  }

  const { targetTileId } = troopMovementEvent;

  const tileExists = database.selectValue({
    sql: `
      SELECT EXISTS (
        SELECT 1
        FROM
          tiles
        WHERE
          id = $target_tile_id
      ) AS tile_exists;
    `,
    bind: { $target_tile_id: targetTileId },
    schema: coercedBooleanSchema,
  });

  if (!tileExists) {
    errors.push('Target tile does not exist');
  }

  if (
    isAttackTroopMovementEvent(troopMovementEvent) ||
    isRaidTroopMovementEvent(troopMovementEvent)
  ) {
    const isVillageOrOasis = database.selectValue({
      sql: `
        SELECT EXISTS (
          SELECT 1
          FROM
            tiles t
            LEFT JOIN villages v ON v.tile_id = t.id
            LEFT JOIN oasis o ON o.tile_id = t.id
          WHERE
            t.id = $target_tile_id
            AND (v.id IS NOT NULL OR o.id IS NOT NULL)
        ) AS is_village_or_oasis;
      `,
      bind: { $target_tile_id: targetTileId },
      schema: coercedBooleanSchema,
    });

    if (!isVillageOrOasis) {
      errors.push('Target must be a village or an oasis');
    }
  }

  if (isFindNewVillageTroopMovementEvent(troopMovementEvent)) {
    const { troops, villageId } = troopMovementEvent;

    const isUnoccupied = database.selectValue({
      sql: `
        SELECT EXISTS (
          SELECT 1
          FROM
            tiles t
            LEFT JOIN villages v ON v.tile_id = t.id
            LEFT JOIN oasis o ON o.tile_id = t.id
          WHERE
            t.id = $target_tile_id
            AND v.id IS NULL
            AND o.id IS NULL
        ) AS is_unoccupied;
      `,
      bind: { $target_tile_id: targetTileId },
      schema: coercedBooleanSchema,
    });

    if (!isUnoccupied) {
      errors.push('Target tile must be unoccupied');
    }

    const isSettlersAlreadyOnTheWay = database.selectValue({
      sql: `
        SELECT EXISTS (
          SELECT 1
          FROM
            events
          WHERE
            type = 'troopMovementFindNewVillage'
            AND JSON_EXTRACT(meta, '$.targetTileId') = $target_tile_id
        ) AS is_already_on_the_way;
      `,
      bind: { $target_tile_id: targetTileId },
      schema: coercedBooleanSchema,
    });

    if (isSettlersAlreadyOnTheWay) {
      errors.push('Settlers are already on the way to this tile');
    }

    const settlersAmount =
      troops?.find(({ unitId }) => unitId.includes('SETTLER'))?.amount ?? 0;

    if (settlersAmount !== 3) {
      errors.push('Exactly 3 settlers must be selected');
    }

    if (villageId !== undefined) {
      const playerId = getVillagePlayerId(database, villageId);

      const culturePoints = calculatePlayerCulturePointsAt(
        database,
        timestamp,
        playerId,
      )!;

      const { nextVillageCulturePointsRequirement } =
        getPlayerCulturePointsRequirementContext(database, playerId);

      if (culturePoints < nextVillageCulturePointsRequirement) {
        errors.push(
          `Not enough culture points. ${nextVillageCulturePointsRequirement} culture points are required to found the next village.`,
        );
      }
    }
  }

  if (isOasisOccupationTroopMovementEvent(troopMovementEvent)) {
    const { villageId, troops } = troopMovementEvent;

    const oasisStatus = database.selectObject({
      sql: `
        SELECT
          EXISTS (
            SELECT 1
            FROM
              oasis o
            WHERE
              o.tile_id = t.id
          ) AS is_oasis,
          (
            SELECT MAX(o.village_id)
            FROM
              oasis o
            WHERE
              o.tile_id = t.id
          ) = $village_id AS is_occupied_by_you
        FROM
          tiles t
        WHERE
          t.id = $target_tile_id;
      `,
      bind: { $target_tile_id: targetTileId, $village_id: villageId },
      schema: oasisOccupationTargetRowSchema,
    });

    if (oasisStatus?.is_oasis) {
      if (oasisStatus.is_occupied_by_you) {
        errors.push('Oasis is already occupied by you');
      }

      const { occupiedOases, occupiedOasisSlots } = database.selectObject({
        sql: `
          SELECT
            (
              SELECT COUNT(DISTINCT tile_id)
              FROM
                oasis
              WHERE
                village_id = $village_id
            ) AS occupiedOases,
            (
              SELECT
                CASE
                  WHEN bf.level >= 20 THEN 3
                  WHEN bf.level >= 15 THEN 2
                  WHEN bf.level >= 10 THEN 1
                  ELSE 0
                END
              FROM
                building_fields bf
                JOIN building_ids bi ON bi.id = bf.building_id
              WHERE
                bf.village_id = $village_id
                AND bi.building = 'HEROS_MANSION'
              LIMIT 1
            ) AS occupiedOasisSlots;
        `,
        bind: {
          $village_id: villageId,
        },
        schema: oasisOccupationSlotsRowSchema,
      })!;

      if (occupiedOases >= (occupiedOasisSlots ?? 0)) {
        errors.push('No free oasis occupation slots available');
      }

      const hasHero = troops?.some(({ unitId }) => unitId === 'HERO');

      if (!hasHero) {
        errors.push('Hero must be present in selected troops');
      }
    } else {
      errors.push('Target must be an oasis');
    }
  }

  if (
    isReinforcementsTroopMovementEvent(troopMovementEvent) ||
    isRelocationTroopMovementEvent(troopMovementEvent)
  ) {
    const { villageId } = troopMovementEvent;

    const targetVillageInfo = database.selectObject({
      sql: `
        SELECT
          t.id AS tile_id,
          tt.type AS tile_type,
          cv.tile_id AS current_village_tile_id,
          CASE
            WHEN tt.type = 'free' THEN v.id
            WHEN tt.type = 'oasis' THEN ov.id
          END AS owning_village_id,
          CASE
            WHEN tt.type = 'free' THEN v.player_id
            WHEN tt.type = 'oasis' THEN ov.player_id
          END = $player_id AS is_player_target
        FROM
          tiles t
          JOIN tile_type_ids tt ON tt.id = t.type_id
          JOIN villages cv ON cv.id = $village_id
          LEFT JOIN villages v ON v.tile_id = t.id
          LEFT JOIN villages ov ON ov.id = (
              SELECT MAX(o.village_id)
              FROM
                oasis o
              WHERE
                o.tile_id = t.id
          )
        WHERE
          t.id = $target_tile_id;
      `,
      bind: {
        $target_tile_id: targetTileId,
        $village_id: villageId,
        $player_id: PLAYER_ID,
      },
      schema: troopTargetRowSchema,
    });

    if (targetVillageInfo?.owning_village_id === null) {
      errors.push(
        'Reinforcements and relocations can only be sent to your own villages or oases',
      );
    } else if (targetVillageInfo) {
      if (
        targetVillageInfo.tile_id === targetVillageInfo.current_village_tile_id
      ) {
        errors.push('Target tile cannot be the current village');
      }

      if (!targetVillageInfo.is_player_target) {
        errors.push('Target tile must belong to you');
      }

      if (
        isRelocationTroopMovementEvent(troopMovementEvent) &&
        targetVillageInfo.tile_type === 'oasis'
      ) {
        errors.push('Troops can not be relocated to oasis');
      }
    } else {
      errors.push('Target tile does not exist');
    }
  }

  return errors;
};
