import { prngMulberry32 } from 'ts-seedrandom';
import { z } from 'zod';
import type { Server } from '@pillage-first/types/models/server';
import { villageSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { seededRandomIntFromInterval } from '@pillage-first/utils/random';
import { numberSchema } from '../../utils/zod/primitive-schemas';

const occupiedOasisVillageRowSchema = z.strictObject({
  id: villageSchema.shape.id,
  ...villageSchema.shape.coordinates.shape,
  hero_mansion_level: numberSchema,
});

const oasisSchema = z.strictObject({
  id: numberSchema,
  x: numberSchema,
  y: numberSchema,
});

const getOasisSlots = (heroMansionLevel: number): number => {
  if (heroMansionLevel >= 20) {
    return 3;
  }

  if (heroMansionLevel >= 15) {
    return 2;
  }

  return 1;
};

export const occupiedOasisSeeder = (
  database: DbFacade,
  server: Server,
): void => {
  const prng = prngMulberry32(server.seed);

  const villageFields = database.selectObjects({
    sql: `
      SELECT
        v.id,
        t.x,
        t.y,
        MAX(bf.level) AS hero_mansion_level
      FROM
        building_fields bf
          JOIN villages v ON v.id = bf.village_id
          JOIN tiles t ON t.id = v.tile_id
      WHERE
        bf.building_id = (SELECT id FROM building_ids WHERE building = 'HEROS_MANSION')
        AND bf.level >= 10
      GROUP BY
        v.id
      ORDER BY
        v.id;
    `,
    schema: occupiedOasisVillageRowSchema,
  });

  const occupiableOasis = database.selectObjects({
    sql: `
      SELECT tiles.id, x, y
      FROM
        tiles
      WHERE
        type_id = (SELECT id FROM tile_type_ids WHERE type = 'oasis');
    `,
    schema: oasisSchema,
  });

  const occupiableOasisMap = new Map<
    `${number}-${number}`,
    z.infer<typeof oasisSchema>
  >(occupiableOasis.map((oasis) => [`${oasis.x}-${oasis.y}`, oasis]));

  const oasisByVillages: [number, number][] = [];

  for (const { hero_mansion_level, id: villageId, x, y } of villageFields) {
    const maxOasisAmount = getOasisSlots(hero_mansion_level);

    let assignedOasisCounter = 0;

    outer: for (let dx = -3; dx <= 3; dx += 1) {
      for (let dy = -3; dy <= 3; dy += 1) {
        const key: `${number}-${number}` = `${x + dx}-${y + dy}`;

        const candidateTile = occupiableOasisMap.get(key);
        if (!candidateTile) {
          continue;
        }

        const willOasisBeAssigned =
          seededRandomIntFromInterval(prng, 1, 3) === 1;

        if (!willOasisBeAssigned) {
          continue;
        }

        oasisByVillages.push([villageId, candidateTile.id]);
        assignedOasisCounter += 1;

        // Delete key to make sure other villages can't overwrite it
        occupiableOasisMap.delete(key);

        if (assignedOasisCounter === maxOasisAmount) {
          break outer;
        }
      }
    }
  }

  const stmt = database.prepare({
    sql: 'UPDATE oasis SET village_id = $village_id WHERE tile_id = $tile_id;',
  });

  for (const resultSet of oasisByVillages) {
    const [villageId, tileId] = resultSet;
    stmt.bind({ $village_id: villageId, $tile_id: tileId }).stepReset();
  }
};
