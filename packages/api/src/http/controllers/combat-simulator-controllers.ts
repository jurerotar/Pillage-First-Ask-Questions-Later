import {
  type CombatDto,
  combatDtoSchema,
  combatRequestDtoSchema,
} from '@pillage-first/types/dtos/combat';
import { resolveCombat } from '../../utils/combat-engine';
import { createController } from '../controller';

export const simulateCombat = createController('/combat-simulator', 'query', {
  summary: 'Preview a combat simulator report',
  requestBody: combatRequestDtoSchema,
  response: combatDtoSchema,
})(({ body }): CombatDto => {
  const simulatorTileId = 0;

  return {
    type: 'battle',
    combatMode: body.combatMode,
    playerRole: body.playerRole,
    battle: resolveCombat(body, {
      attacker: { tileId: simulatorTileId, effects: [] },
      defender: { tileId: simulatorTileId, effects: [] },
    }),
  };
});
