import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import type { UnitId } from '@pillage-first/types/models/unit';
import { reportScoutingMission } from '../../../utils/scouting';
import {
  getMovementDuration,
  getTravelDuration,
  isVillageOrOasis,
  validateTroopDeparture,
} from '../../../utils/troop-movements';
import { removeTroops } from '../../../utils/troops';
import { defineEventResolver } from '../resolver';

export const scoutingMovementResolver =
  defineEventResolver<'troopMovementScouting'>(
    (database, event) => ({
      validate: () => {
        const { troops, targetTileId } = event;

        if (!event.scoutingTarget) {
          return ['Select a scouting target'];
        }

        const units = Object.keys(troops) as UnitId[];

        if (
          !units.length ||
          units.some((id) => getUnitDefinition(id).tier !== 'scout')
        ) {
          return ['Only scouts can scout'];
        }

        if (!isVillageOrOasis(database, targetTileId)) {
          return ['Target must be a village or an oasis'];
        }

        return validateTroopDeparture(database, event);
      },
      duration: () => {
        return getMovementDuration(database, () =>
          getTravelDuration(database, event),
        );
      },
      afterInsert: () => {
        removeTroops(
          database,
          event.originTileId,
          event.originTileId,
          event.troops,
        );
      },
    }),
    (database, event, createEvents) => {
      const { villageId, targetTileId, originTileId, resolvesAt } = event;

      // A village may have disappeared while the scouts were travelling.
      if (isVillageOrOasis(database, targetTileId)) {
        reportScoutingMission(database, event);
      }

      createEvents<'troopMovementReturn'>(database, {
        type: 'troopMovementReturn',
        originalMovementType: event.type,
        startsAt: resolvesAt,
        villageId,
        originTileId: targetTileId,
        targetTileId: originTileId,
        troops: event.troops,
      });

      return {
        affectedVillageIds: [villageId],
        affectedTileIds: [originTileId, targetTileId],
      };
    },
  );
