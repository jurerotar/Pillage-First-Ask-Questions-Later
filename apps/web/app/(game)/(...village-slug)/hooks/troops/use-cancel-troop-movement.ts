import { useMutation } from '@tanstack/react-query';
import { use, useRef } from 'react';
import { troopMovementsCacheKey } from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api/api-context';
import { invalidateQueries } from 'app/utils/react-query';

export const useCancelTroopMovement = () => {
  const { apiClient } = use(ApiContext);

  const cancellingId = useRef<number | null>(null);

  const { mutate, isPending: isCancelling } = useMutation({
    mutationFn: async (eventId: number) => {
      await apiClient.delete('/troop-movements/:eventId', {
        path: { eventId },
      });
    },
    onError: () => {
      cancellingId.current = null;
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [[troopMovementsCacheKey]]);
    },
  });

  const cancelTroopMovement = (eventId: number) => {
    // The row can still be clickable before the pending state renders.
    if (cancellingId.current === eventId) {
      return;
    }

    cancellingId.current = eventId;
    mutate(eventId);
  };

  return {
    cancelTroopMovement,
    isCancelling,
  };
};
