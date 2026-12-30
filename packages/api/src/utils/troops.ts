import { z } from 'zod';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import { woundedTroopDtoSchema } from '@pillage-first/types/dtos/player';
import type { BattleUnit } from '@pillage-first/types/models/battle';
import { buildingIdSchema } from '@pillage-first/types/models/building';
import type { Troop, TroopAmounts } from '@pillage-first/types/models/troop';
import type { Unit } from '@pillage-first/types/models/unit';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { calculateBattleUnitCasualties } from '@pillage-first/utils/game/combat';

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

export const getTroopBindings = (
  tileId: number,
  sourceTileId: number,
  troops: TroopAmounts,
) => {
  return {
    $amounts: JSON.stringify(troops),
    $tile_id: tileId,
    $source_tile_id: sourceTileId,
  };
};

export const addTroops = (
  database: DbFacade,
  tileId: number,
  sourceTileId: number,
  troops: TroopAmounts,
) => {
  const units = Object.keys(troops) as Troop['unitId'][];

  if (units.length === 0) {
    return;
  }

  if (units.length === 1) {
    const [unitId] = units;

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
        $unit_id: unitId,
        $amount: troops[unitId]!,
        $tile_id: tileId,
        $source_tile_id: sourceTileId,
      },
    });

    return;
  }

  const bind = getTroopBindings(tileId, sourceTileId, troops);

  database.exec({
    sql: `
      INSERT INTO troops (unit_id, amount, tile_id, source_tile_id)
      SELECT
        u.id,
        t.value,
        $tile_id,
        $source_tile_id
      FROM json_each($amounts) AS t
        CROSS JOIN unit_ids u
      WHERE u.unit = t.key
      ON CONFLICT (unit_id, tile_id, source_tile_id) DO UPDATE SET
        amount = troops.amount + EXCLUDED.amount;
    `,
    bind,
  });
};

export const removeTroops = (
  database: DbFacade,
  tileId: number,
  sourceTileId: number,
  troops: TroopAmounts,
) => {
  const units = Object.keys(troops) as Troop['unitId'][];

  if (units.length === 0) {
    return;
  }

  if (units.length === 1) {
    const [unitId] = units;
    const bind = {
      $unit_id: unitId,
      $amount: troops[unitId]!,
      $tile_id: tileId,
      $source_tile_id: sourceTileId,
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

  const bind = getTroopBindings(tileId, sourceTileId, troops);

  database.exec({
    sql: `
      DELETE FROM troops
      WHERE id IN (
        SELECT t.id
        FROM json_each($amounts) AS requested
          CROSS JOIN unit_ids u
          CROSS JOIN troops t
        WHERE u.unit = requested.key
          AND t.unit_id = u.id
          AND t.tile_id = $tile_id
          AND t.source_tile_id = $source_tile_id
          AND t.amount <= requested.value
      );
    `,
    bind,
  });

  database.exec({
    sql: `
      UPDATE troops
      SET amount = troops.amount - requested.value
      FROM json_each($amounts) AS requested
        CROSS JOIN unit_ids u
      WHERE u.unit = requested.key
        AND troops.unit_id = u.id
        AND troops.tile_id = $tile_id
        AND troops.source_tile_id = $source_tile_id;
    `,
    bind,
  });
};

const calculateWoundedTroopAmountAt = (
  amount: number,
  updatedAt: number,
  timestamp: number,
): number => {
  const elapsed = Math.max(0, timestamp - updatedAt);

  return Math.round(
    amount *
      (1 - WOUNDED_TROOP_DECAY_RATE_PER_DAY) ** (elapsed / DAY_IN_MILLISECONDS),
  );
};

export const hospitalizeBattleCasualties = (
  database: DbFacade,
  sourceTileId: number,
  units: readonly BattleUnit[],
  timestamp: number,
) => {
  const hospital = database.selectObject({
    sql: `
      SELECT v.id AS villageId, bi.building
      FROM villages v
        JOIN building_fields bf ON bf.village_id = v.id
        JOIN building_ids bi ON bi.id = bf.building_id
      WHERE v.tile_id = $source
        AND bi.building IN ('HOSPITAL', 'ASCLEPEION')
        AND bf.level > 0
      LIMIT 1;
    `,
    bind: { $source: sourceTileId },
    schema: z.strictObject({
      villageId: z.number(),
      building: buildingIdSchema.extract(['HOSPITAL', 'ASCLEPEION']),
    }),
  });

  if (!hospital) {
    return;
  }

  const rate = hospital.building === 'ASCLEPEION' ? 0.6 : 0.4;
  const wounded: TroopAmounts = {};

  for (const unit of units) {
    const { category } = getUnitDefinition(unit.unitId);

    if (category !== 'infantry' && category !== 'cavalry') {
      continue;
    }

    const losses = calculateBattleUnitCasualties(unit) - unit.amountBandaged;
    unit.amountHospitalized = Math.floor(losses * rate);

    if (unit.amountHospitalized > 0) {
      wounded[unit.unitId] = unit.amountHospitalized;
    }
  }

  if (Object.keys(wounded).length === 0) {
    return;
  }

  materializeWoundedTroopsAt(database, hospital.villageId, timestamp);

  database.exec({
    sql: `
      INSERT INTO wounded_troops (village_id, unit_id, amount, updated_at)
      SELECT $village, ui.id, w.value, $timestamp
      FROM json_each($wounded) w
        JOIN unit_ids ui ON ui.unit = w.key
      WHERE true
      ON CONFLICT (village_id, unit_id) DO UPDATE SET
        amount = wounded_troops.amount + excluded.amount,
        updated_at = excluded.updated_at;
    `,
    bind: {
      $village: hospital.villageId,
      $timestamp: timestamp,
      $wounded: JSON.stringify(wounded),
    },
  });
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
