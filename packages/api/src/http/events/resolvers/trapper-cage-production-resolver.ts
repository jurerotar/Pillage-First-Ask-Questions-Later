import {
  calculateTrapperCapacity,
  TRAPPER_CAGE_BASE_DURATION,
  TRAPPER_CAGE_COST,
} from '@pillage-first/game-assets/utils/trapper';
import { baseEventDtoSchema } from '@pillage-first/types/dtos/event';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { mapResourceBundle } from '@pillage-first/types/models/resource';
import { speedSchema } from '@pillage-first/types/models/server';
import { getVillageBuildingLevel } from '../../../utils/buildings';
import {
  coercedBooleanSchema,
  numberSchema,
} from '../../../utils/zod/primitive-schemas';
import { defineEventResolver, type Resolver } from '../resolver';

const resolveTrapperCageProduction: Resolver<
  GameEvent<'trapperCageProduction'>
> = (database, args) => {
  const { villageId } = args;
  const trapperLevel = getVillageBuildingLevel(database, villageId, 'TRAPPER');

  database.exec({
    sql: `
      INSERT INTO trapper_cages (village_id)
      SELECT $village_id
      WHERE (
        SELECT COUNT(*) FROM trapper_cages WHERE village_id = $village_id
      ) < $capacity;
    `,
    bind: {
      $village_id: villageId,
      $capacity: calculateTrapperCapacity(trapperLevel),
    },
  });

  return {
    affectedVillageIds: [villageId],
    affectedTileIds: [],
  };
};

export const trapperCageProductionResolver =
  defineEventResolver<'trapperCageProduction'>(
    (database, event) => ({
      validate: () => {
        const { villageId, amount } = event;

        const trapperLevel = getVillageBuildingLevel(
          database,
          villageId,
          'TRAPPER',
        );

        if (trapperLevel < 1) {
          return ['Trapper does not exist'];
        }

        const currentCageAmount = database.selectValue({
          sql: `
            SELECT COUNT(*)
            FROM
              trapper_cages
            WHERE
              village_id = $village_id;
          `,
          bind: {
            $village_id: villageId,
          },
          schema: numberSchema,
        })!;

        const queuedCageAmount =
          database.selectValue({
            sql: `
              SELECT COUNT(*)
              FROM
                events
              WHERE
                village_id = $village_id
                AND type = 'trapperCageProduction';
            `,
            bind: {
              $village_id: villageId,
            },
            schema: numberSchema,
          }) ?? 0;

        const capacity = calculateTrapperCapacity(trapperLevel);

        if (currentCageAmount + queuedCageAmount + amount > capacity) {
          return ['Trapper cage capacity exceeded'];
        }

        return [];
      },
      cost: () => {
        const isFreeUnitTrainingEnabled = database.selectValue({
          sql: 'SELECT is_free_unit_training_enabled FROM developer_settings',
          schema: coercedBooleanSchema,
        });

        if (isFreeUnitTrainingEnabled) {
          return [0, 0, 0, 0];
        }

        return mapResourceBundle(
          TRAPPER_CAGE_COST,
          (cost) => cost * event.amount,
        );
      },
      duration: () => {
        const isInstantUnitTrainingEnabled = database.selectValue({
          sql: 'SELECT is_instant_unit_training_enabled FROM developer_settings',
          schema: coercedBooleanSchema,
        });

        if (isInstantUnitTrainingEnabled) {
          return 0;
        }

        const speed = database.selectValue({
          sql: 'SELECT speed FROM servers LIMIT 1;',
          schema: speedSchema,
        })!;

        return TRAPPER_CAGE_BASE_DURATION / speed;
      },
      startTime: () => {
        const { villageId } = event;
        const now = Date.now();

        return database.selectValue({
          sql: `
            SELECT COALESCE(MAX(resolves_at), $now)
            FROM
              events
            WHERE
              village_id = $village_id
              AND type = 'trapperCageProduction';
          `,
          bind: {
            $village_id: villageId,
            $now: now,
          },
          schema: baseEventDtoSchema.shape.resolvesAt,
        })!;
      },
    }),
    resolveTrapperCageProduction,
  );
