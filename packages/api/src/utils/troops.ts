import { z } from 'zod';
import { woundedTroopDtoSchema } from '@pillage-first/types/dtos/player';
import type { Troop } from '@pillage-first/types/models/troop';
import type { Unit } from '@pillage-first/types/models/unit';
import type { DbFacade } from '@pillage-first/utils/facades/database';

const woundedTroopStateRowSchema = z.strictObject({
  amount: woundedTroopDtoSchema.shape.amount,
  updated_at: woundedTroopDtoSchema.shape.updatedAt,
});

const woundedTroopRowSchema = z.strictObject({
  unit_id: woundedTroopDtoSchema.shape.unitId,
  ...woundedTroopStateRowSchema.shape,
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
