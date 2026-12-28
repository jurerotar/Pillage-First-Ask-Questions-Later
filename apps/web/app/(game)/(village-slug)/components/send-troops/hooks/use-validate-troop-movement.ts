import { useMutation } from '@tanstack/react-query';
import { use } from 'react';
import type { ApiRoutesByMethod } from '@pillage-first/api/api-route-types';
import type { TroopMission } from 'app/(game)/(village-slug)/hooks/use-village-troops';
import { ApiContext } from 'app/(game)/providers/api-context';

type ValidateMovement =
  ApiRoutesByMethod['post']['/troop-movements/validate']['operation'];
type ValidateTroopMovementArgs = ValidateMovement['requestBody'] & TroopMission;
type ValidateTroopMovementResponse = ValidateMovement['response'];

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
