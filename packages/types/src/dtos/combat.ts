import { z } from 'zod';
import { battleSideSchema } from '../models/battle';
import {
  type CombatParticipant,
  combatInputSchema,
  combatModeSchema,
  combatResultSchema,
} from '../models/combat';
import { battleReportSchema } from '../models/report';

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
  .safeExtend({ playerRole: battleSideSchema })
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
  playerRole: battleSideSchema,
  battle: combatResultSchema,
});

export type CombatRequestDto = z.infer<typeof combatRequestDtoSchema>;
export type CombatDto = z.infer<typeof combatDtoSchema>;
