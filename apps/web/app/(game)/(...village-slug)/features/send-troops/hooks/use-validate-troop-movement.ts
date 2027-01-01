import { useMutation } from '@tanstack/react-query';
import { use } from 'react';
import { z } from 'zod';
import type { TroopAmounts } from '@pillage-first/types/models/troop';
import type { TroopMission } from 'app/(game)/(...village-slug)/hooks/troops/use-village-troops';
import { ApiContext } from 'app/(game)/providers/api/api-context';

type ValidateTroopMovementArgs = TroopMission & {
  troops: TroopAmounts;
  targetTileId: number;
  originTileId: number;
};

const validateTroopMovementSchema = z.strictObject({
  errors: z.array(z.string()),
});

type ValidateTroopMovementResponse = z.infer<
  typeof validateTroopMovementSchema
>;

export const useValidateTroopMovement = () => {
  const { apiClient } = use(ApiContext);

  const { mutateAsync: validateTroopMovement } = useMutation<
    ValidateTroopMovementResponse,
    Error,
    ValidateTroopMovementArgs
  >({
    mutationFn: async (args) => {
      const { data } = await apiClient.post('/troop-movements/validate', {
        body: args,
      });

      return data;
    },
  });

  return {
    validateTroopMovement,
  };
};
