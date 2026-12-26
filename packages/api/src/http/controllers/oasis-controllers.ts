import { z } from 'zod';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { villageSchema } from '@pillage-first/types/models/village';
import {
  abandonOasisQuery,
  deleteOasisEffectsQuery,
} from '../../queries/oasis-queries';
import { selectVillageIdByTileIdQuery } from '../../queries/village-queries';
import { requireVillageBuildingLevel } from '../../utils/buildings';
import { createEvents } from '../../utils/create-event';
import {
  occupyOasisForVillage,
  returnOasisReinforcements,
  scheduleOasisRepopulationIfEligible,
} from '../../utils/oasis';
import { updateResourceSiteResourcesAt } from '../../utils/resource-site';
import { createController } from '../controller';

export const occupyOasis = createController(
  '/tiles/:tileId/oasis/:oasisTileId',
  'post',
  {
    summary: 'Occupy oasis',
    requestParams: {
      path: z.strictObject({
        tileId: z.coerce.number().pipe(tileIdSchema),
        oasisTileId: z.coerce.number().pipe(tileIdSchema),
      }),
    },
  },
)(({ database, path: { oasisTileId, tileId } }) => {
  database.transaction((db) => {
    const villageId = db.selectValue({
      sql: selectVillageIdByTileIdQuery,
      bind: {
        $tile_id: tileId,
      },
      schema: villageSchema.shape.id,
    })!;

    requireVillageBuildingLevel(
      db,
      villageId,
      'RALLY_POINT',
      'A Rally Point is needed to occupy an oasis',
    );

    occupyOasisForVillage(db, villageId, oasisTileId, Date.now());
  });
});

export const abandonOasis = createController(
  '/tiles/:tileId/oasis/:oasisTileId',
  'delete',
  {
    summary: 'Abandon oasis',
    requestParams: {
      path: z.strictObject({
        tileId: z.coerce.number().pipe(tileIdSchema),
        oasisTileId: z.coerce.number().pipe(tileIdSchema),
      }),
    },
  },
)(({ database, path: { oasisTileId, tileId } }) => {
  database.transaction((db) => {
    const now = Date.now();
    const villageId = db.selectValue({
      sql: selectVillageIdByTileIdQuery,
      bind: {
        $tile_id: tileId,
      },
      schema: villageSchema.shape.id,
    })!;

    updateResourceSiteResourcesAt(db, tileId, now);

    returnOasisReinforcements(createEvents, db, oasisTileId, villageId, now);

    db.exec({
      sql: deleteOasisEffectsQuery,
      bind: {
        $village_id: villageId,
        $source_specifier: oasisTileId,
      },
    });

    db.exec({
      sql: abandonOasisQuery,
      bind: {
        $oasis_tile_id: oasisTileId,
        $village_id: villageId,
      },
    });

    const abandonedRows = db.selectValue({
      sql: 'SELECT changes()',
      schema: z.number(),
    });

    if (abandonedRows) {
      scheduleOasisRepopulationIfEligible(
        createEvents,
        db,
        oasisTileId,
        now,
        'abandonment',
      );
    }
  });
});
