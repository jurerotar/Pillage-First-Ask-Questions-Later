import { calculateTotalUnitWheatConsumption } from '@pillage-first/game-assets/utils/troops';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import { troopEntries } from '@pillage-first/types/models/troop';
import { resolveScouting } from '../../../combat-engine';
import { getScoutingInput } from '../../../utils/combat';
import { removeTroopWheatConsumption } from '../../../utils/reinforcements';
import { reportScoutingMission } from '../../../utils/scouting';
import {
  createReturnMovement,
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
      const { villageId, targetTileId, originTileId, resolvesAt } = event;

      const affected = {
        affectedVillageIds: [villageId],
        affectedTileIds: [originTileId, targetTileId],
      };

      // A village may have disappeared while the scouts were travelling.
      if (!isVillageOrOasis(database, targetTileId)) {
        createReturnMovement(database, createEvents, event, event.troops);

        return affected;
      }

      const input = getScoutingInput(database, event);
      const { attacker, survivors, casualties } = resolveScouting(input);

      const successful = Object.keys(survivors).length > 0;
      const detected = Object.keys(casualties).length > 0;

      reportScoutingMission(database, event, input, {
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

      return affected;
    },
  );
