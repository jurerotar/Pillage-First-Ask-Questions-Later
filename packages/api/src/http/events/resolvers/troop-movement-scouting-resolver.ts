import { calculateTotalUnitWheatConsumption } from '@pillage-first/game-assets/utils/troops';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import { troopEntries } from '@pillage-first/types/models/troop';
import { resolveScouting } from '../../../utils/combat-engine';
import { getCombatParticipants } from '../../../utils/combat-state';
import { removeTroopWheatConsumption } from '../../../utils/reinforcements';
import {
  getScoutingTarget,
  reportScoutingMission,
} from '../../../utils/scouting';
import {
  createReturnMovement,
  getMovementDuration,
  getTravelDuration,
  isVillageOrOasis,
  returnTroopsOnArrival,
  validateTroopDeparture,
} from '../../../utils/troop-movements';
import { removeTroops } from '../../../utils/troops';
import { defineEventResolver } from '../resolver';

export const scoutingMovementResolver =
  defineEventResolver<'troopMovementScouting'>(
    (database, event) => ({
      validate: () => {
        const { troops, originTileId, targetTileId } = event;

        if (originTileId === targetTileId) {
          return ['A village cannot scout itself'];
        }

        const units = troopEntries(troops);

        if (
          !units.length ||
          units.some(([id]) => getUnitDefinition(id).tier !== 'scout')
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
      if (event.onArrival === 'return') {
        return returnTroopsOnArrival(database, createEvents, event);
      }

      const target = getScoutingTarget(database, event);

      // A village may have disappeared while the scouts were travelling.
      if (!target) {
        return returnTroopsOnArrival(database, createEvents, event);
      }

      const { villageId, targetTileId, originTileId, resolvesAt } = event;
      const participants = getCombatParticipants(database, event);
      const { attacker, survivors, casualties } = resolveScouting({
        ...participants,
        wallLevel: target.wallLevel,
      });

      const successful = Object.keys(survivors).length > 0;
      const detected = Object.keys(casualties).length > 0;

      reportScoutingMission(database, event, participants, {
        target,
        attacker,
        successful,
        detected,
      });

      if (detected) {
        removeTroopWheatConsumption(
          database,
          originTileId,
          calculateTotalUnitWheatConsumption(casualties),
          resolvesAt,
        );
      }

      createReturnMovement(database, createEvents, event, survivors);

      return {
        affectedVillageIds: [villageId],
        affectedTileIds: [originTileId, targetTileId],
      };
    },
  );
