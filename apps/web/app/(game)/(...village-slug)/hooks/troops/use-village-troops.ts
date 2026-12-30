import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { use, useCallback } from 'react';
import type {
  CatapultTarget,
  GameEvent,
  ScoutingTarget,
  TroopMovementEventType,
} from '@pillage-first/types/models/game-event';
import type { TroopAmounts } from '@pillage-first/types/models/troop';
import type { Village } from '@pillage-first/types/models/village';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import {
  effectsCacheKey,
  sentReinforcementsCacheKey,
  troopMovementsCacheKey,
  villageTroopsCacheKey,
  villageUnitCountCacheKey,
} from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api/api-context';
import { invalidateQueries } from 'app/utils/react-query';

type SendTroopsEventType = Exclude<
  TroopMovementEventType,
  'troopMovementReturn' | 'troopMovementAdventure'
>;

export type TroopMission =
  | { type: 'troopMovementScouting'; scoutingTarget: ScoutingTarget }
  | { type: Exclude<SendTroopsEventType, 'troopMovementScouting'> };

type SendTroopsArgs = TroopMission & {
  villageId?: Village['id'];
  originTileId?: Village['tileId'];
  troops: GameEvent<'troopMovementReinforcements'>['troops'];
  targetTileId: Village['tileId'];
  catapultTargets?: CatapultTarget[];
};

type RelocateReinforcementsArgs = {
  sourceTileId: number;
  troops: TroopAmounts;
};

type ReturnSentReinforcementsArgs = {
  stationedTileId: number;
  troops: TroopAmounts;
};

type RelocateSentReinforcementsArgs = ReturnSentReinforcementsArgs;

export const useVillageTroops = () => {
  const { apiClient } = use(ApiContext);
  const { currentVillage } = useCurrentVillage();

  const { data: villageTroops } = useSuspenseQuery({
    queryKey: [villageTroopsCacheKey, currentVillage.tileId],
    queryFn: async () => {
      const { data } = await apiClient.get('/tiles/:tileId/stationed-troops', {
        path: {
          tileId: currentVillage.tileId,
        },
      });

      return data;
    },
  });

  const { data: sentReinforcements } = useSuspenseQuery({
    queryKey: [sentReinforcementsCacheKey, currentVillage.tileId],
    queryFn: async () => {
      const { data } = await apiClient.get(
        '/tiles/:tileId/sent-reinforcements',
        {
          path: {
            tileId: currentVillage.tileId,
          },
        },
      );

      return data;
    },
  });

  const getDeployableTroops = useCallback(() => {
    return villageTroops.filter(
      ({ tileId, sourceTileId }) =>
        tileId === currentVillage.tileId &&
        sourceTileId === currentVillage.tileId,
    );
  }, [villageTroops, currentVillage]);

  const { mutate: sendTroops, isPending: isSendingTroops } = useMutation({
    mutationFn: async ({
      villageId,
      originTileId,
      ...movement
    }: SendTroopsArgs) => {
      await apiClient.post('/events', {
        body: {
          villageId: villageId ?? currentVillage.id,
          originTileId: originTileId ?? currentVillage.tileId,
          ...movement,
        },
      });
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [
        [villageTroopsCacheKey, currentVillage.tileId],
        [villageUnitCountCacheKey, currentVillage.id],
        [troopMovementsCacheKey],
      ]);
    },
  });

  const { mutate: relocateReinforcements } = useMutation({
    mutationFn: async ({
      sourceTileId,
      troops,
    }: RelocateReinforcementsArgs) => {
      await apiClient.post('/tiles/:tileId/relocate-reinforcements', {
        path: {
          tileId: currentVillage.tileId,
        },
        body: {
          sourceTileId,
          troops,
        },
      });
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [
        [villageTroopsCacheKey, currentVillage.tileId],
        [villageUnitCountCacheKey, currentVillage.id],
        [effectsCacheKey, currentVillage.tileId],
      ]);
    },
  });

  const { mutate: returnReinforcements } = useMutation({
    mutationFn: async ({
      sourceTileId,
      troops,
    }: RelocateReinforcementsArgs) => {
      await apiClient.post('/tiles/:tileId/return-reinforcements', {
        path: {
          tileId: currentVillage.tileId,
        },
        body: {
          sourceTileId,
          troops,
        },
      });
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [
        [villageTroopsCacheKey, currentVillage.tileId],
        [villageUnitCountCacheKey, currentVillage.id],
        [troopMovementsCacheKey],
        [effectsCacheKey, currentVillage.tileId],
      ]);
    },
  });

  const { mutate: returnSentReinforcements } = useMutation({
    mutationFn: async ({
      stationedTileId,
      troops,
    }: ReturnSentReinforcementsArgs) => {
      await apiClient.post('/tiles/:tileId/return-sent-reinforcements', {
        path: {
          tileId: currentVillage.tileId,
        },
        body: {
          stationedTileId,
          troops,
        },
      });
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [
        [sentReinforcementsCacheKey, currentVillage.tileId],
        [villageUnitCountCacheKey, currentVillage.id],
        [troopMovementsCacheKey],
        [effectsCacheKey, currentVillage.tileId],
      ]);
    },
  });

  const { mutate: relocateSentReinforcements } = useMutation({
    mutationFn: async ({
      stationedTileId,
      troops,
    }: RelocateSentReinforcementsArgs) => {
      await apiClient.post('/tiles/:tileId/relocate-sent-reinforcements', {
        path: {
          tileId: currentVillage.tileId,
        },
        body: {
          stationedTileId,
          troops,
        },
      });
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [
        [sentReinforcementsCacheKey, currentVillage.tileId],
        [villageUnitCountCacheKey, currentVillage.id],
      ]);
    },
  });

  return {
    villageTroops,
    sentReinforcements,
    sendTroops,
    isSendingTroops,
    relocateReinforcements,
    returnReinforcements,
    relocateSentReinforcements,
    returnSentReinforcements,
    getDeployableTroops,
  };
};
