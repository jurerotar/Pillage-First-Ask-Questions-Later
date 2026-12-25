import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { use } from 'react';
import { useTranslation } from 'react-i18next';
import type { TroopAmounts } from '@pillage-first/types/models/troop';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import {
  farmListsCacheKey,
  farmListTargetsCacheKey,
} from 'app/(game)/constants/query-keys';
import { useGameToast } from 'app/(game)/hooks/use-game-toast';
import { ApiContext } from 'app/(game)/providers/api-context';
import { invalidateQueries } from 'app/utils/react-query';

export const useFarmLists = () => {
  const { t } = useTranslation();
  const gameToast = useGameToast();
  const { apiClient } = use(ApiContext);
  const { currentVillage } = useCurrentVillage();

  const { data: farmLists } = useSuspenseQuery({
    queryKey: [farmListsCacheKey],
    queryFn: async () => {
      const { data } = await apiClient.get('/me/farm-lists');

      return data;
    },
  });

  const { mutate: createFarmList } = useMutation({
    mutationFn: async (name: string) => {
      await apiClient.post('/villages/:villageId/farm-lists', {
        path: {
          villageId: currentVillage.id,
        },
        body: { name },
      });
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [[farmListsCacheKey]]);
    },
  });

  const { mutate: deleteFarmList } = useMutation({
    mutationFn: async (farmListId: number) => {
      await apiClient.delete('/farm-lists/:farmListId', {
        path: {
          farmListId,
        },
      });
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [[farmListsCacheKey]]);
    },
  });

  const { mutate: updateFarmList } = useMutation({
    mutationFn: async ({
      id,
      name,
      villageId,
    }: {
      id: number;
      name?: string;
      villageId?: number;
    }) => {
      await apiClient.patch('/farm-lists/:farmListId', {
        path: {
          farmListId: id,
        },
        body: { name, villageId },
      });
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [[farmListsCacheKey]]);
    },
  });

  const { mutate: renameFarmList } = useMutation({
    mutationFn: async ({ id, name }: { id: number; name: string }) => {
      await apiClient.patch('/farm-lists/:farmListId', {
        path: {
          farmListId: id,
        },
        body: { name },
      });
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [[farmListsCacheKey]]);
    },
  });

  const { mutate: addTileToFarmList, isPending: isAddingTileToFarmList } =
    useMutation({
      mutationFn: async ({
        farmListId,
        tileId,
        troops,
      }: {
        farmListId: number;
        tileId: number;
        troops: TroopAmounts;
      }) => {
        await apiClient.post('/farm-lists/:farmListId/tiles', {
          path: {
            farmListId,
          },
          body: { tileId, troops },
        });
      },
      onSuccess: async (_data, _vars, _onMutateResult, context) => {
        await invalidateQueries(context, [
          [farmListsCacheKey],
          [farmListTargetsCacheKey],
        ]);
        gameToast('farm-list-target-added', t('Target added to farm list'), {
          variant: 'success',
        });
      },
    });

  const { mutate: updateFarmListTile, isPending: isUpdatingFarmListTile } =
    useMutation({
      mutationFn: async ({
        farmListId,
        tileId,
        troops,
      }: {
        farmListId: number;
        tileId: number;
        troops: TroopAmounts;
      }) => {
        await apiClient.patch('/farm-lists/:farmListId/tiles/:tileId', {
          path: {
            farmListId,
            tileId,
          },
          body: { troops },
        });
      },
      onSuccess: async (_data, _vars, _onMutateResult, context) => {
        await invalidateQueries(context, [[farmListTargetsCacheKey]]);
        gameToast('farm-list-target-updated', t('Troops saved'), {
          variant: 'success',
        });
      },
    });

  const {
    mutate: removeTileFromFarmList,
    isPending: isRemovingTileFromFarmList,
  } = useMutation({
    mutationFn: async ({
      farmListId,
      tileId,
    }: {
      farmListId: number;
      tileId: number;
    }) => {
      await apiClient.delete('/farm-lists/:farmListId/tiles/:tileId', {
        path: {
          farmListId,
          tileId,
        },
      });
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [
        [farmListsCacheKey],
        [farmListTargetsCacheKey],
      ]);
      gameToast(
        'farm-list-target-removed',
        t('Target removed from farm list'),
        {
          variant: 'success',
        },
      );
    },
  });

  return {
    farmLists,
    createFarmList,
    deleteFarmList,
    updateFarmList,
    renameFarmList,
    addTileToFarmList,
    isAddingTileToFarmList,
    updateFarmListTile,
    isUpdatingFarmListTile,
    removeTileFromFarmList,
    isRemovingTileFromFarmList,
  };
};
