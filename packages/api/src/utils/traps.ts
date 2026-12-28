import type { CombatResult } from '@pillage-first/types/models/combat';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import type { DbFacade } from '@pillage-first/utils/facades/database';

export const capturePrisoners = (
  database: DbFacade,
  event: GameEvent<'troopMovementRaid'>,
  villageId: number,
  { attacker }: CombatResult,
) => {
  const prisoners = [];

  for (const { unitId, amountImprisoned } of attacker.units) {
    if (amountImprisoned > 0) {
      prisoners.push({ unitId, amountImprisoned });
    }
  }

  if (prisoners.length === 0) {
    return;
  }

  database.exec({
    sql: `
      WITH prisoners AS (
        SELECT key AS position,
               json_extract(value, '$.unitId') AS unit,
               json_extract(value, '$.amountImprisoned') AS amount
        FROM json_each($prisoners)
      ),
      allocations AS (
        SELECT unit_ids.id AS unit_id, amount,
               SUM(amount) OVER (ORDER BY position) AS last_slot
        FROM prisoners
        JOIN unit_ids ON unit_ids.unit = prisoners.unit
      ),
      cages AS (
        SELECT id, ROW_NUMBER() OVER (ORDER BY id) AS slot
        FROM trapper_cages
        WHERE village_id = $target AND unit_id IS NULL
        ORDER BY id
        LIMIT (SELECT SUM(amount) FROM prisoners)
      )
      UPDATE trapper_cages
      SET source_village_id = $home, unit_id = allocations.unit_id
      FROM cages
      JOIN allocations ON cages.slot BETWEEN last_slot - amount + 1 AND last_slot
      WHERE trapper_cages.id = cages.id
    `,
    bind: {
      $target: villageId,
      $home: event.villageId,
      $prisoners: JSON.stringify(prisoners),
    },
  });
};
