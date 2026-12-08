import { z } from 'zod';
import {
  type CombatParticipant,
  combatInputSchema,
  combatModeSchema,
  combatResultSchema,
} from '../models/combat';
import { battleReportSchema } from '../models/report';

const playerRoleSchema = z.enum(['attacker', 'defender']);

// Leave room for weighted totals such as the combined recruitment cost.
const maxSimulatorTroopsPerSide = 1_000_000_000;

const countTroops = ({ troops }: CombatParticipant) => {
  let count = 0;
  for (const { amount } of troops) {
    count += amount;
  }
  return count;
};

export const combatRequestDtoSchema = combatInputSchema
  .safeExtend({ playerRole: playerRoleSchema })
  .superRefine(({ attacker, defender }, ctx) => {
    let defenderCount = countTroops(defender);

    for (const reinforcement of defender.reinforcements) {
      defenderCount += countTroops(reinforcement);
    }

    const troopCounts = {
      attacker: countTroops(attacker),
      defender: defenderCount,
    };

    for (const [side, count] of Object.entries(troopCounts)) {
      if (count > maxSimulatorTroopsPerSide) {
        ctx.addIssue({
          code: 'custom',
          path: [side, 'troops'],
          message: `Total troops per side cannot exceed ${maxSimulatorTroopsPerSide}`,
        });
      }
    }
  });

export const combatDtoSchema = z.strictObject({
  ...battleReportSchema.pick({ type: true }).shape,
  combatMode: combatModeSchema,
  playerRole: playerRoleSchema,
  battle: combatResultSchema,
});

export type CombatDto = z.infer<typeof combatDtoSchema>;
