import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { use } from 'react';
import type { FarmListDto } from '@pillage-first/types/dtos/farm-list';
import { farmListsCacheKey } from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api-context';
import type {
  ApiPathParams,
  ApiRequestBody,
} from 'app/(game)/providers/utils/typed-api-client';
import { invalidateQueries } from 'app/utils/react-query';

type CreateFarmListArgs = Pick<FarmListDto, 'name' | 'villageId'>;
type UpdateFarmListArgs = Pick<FarmListDto, 'id'> &
  ApiRequestBody<'patch', '/farm-lists/:farmListId'>;
type FarmListTile = ApiPathParams<
  'delete',
  '/farm-lists/:farmListId/tiles/:tileId'
>;

export const useFarmLists = () => {
  const { apiClient } = use(ApiContext);

  const { data: farmLists } = useSuspenseQuery({
    queryKey: [farmListsCacheKey],
    queryFn: async () => {
      const { data } = await apiClient.get('/me/farm-lists');

      return data;
    },
  });

  const { mutate: createFarmList } = useMutation({
    mutationFn: async ({ name, villageId }: CreateFarmListArgs) => {
      await apiClient.post('/villages/:villageId/farm-lists', {
        path: {
          villageId,
        },
        body: { name },
      });
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [[farmListsCacheKey]]);
    },
  });

  const { mutate: deleteFarmList } = useMutation({
    mutationFn: async (farmListId: FarmListDto['id']) => {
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
    mutationFn: async ({ id, name, villageId }: UpdateFarmListArgs) => {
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
    mutationFn: async ({ id, name }: Pick<FarmListDto, 'id' | 'name'>) => {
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

  const getFarmList = async (farmListId: FarmListDto['id']) => {
    const { data } = await apiClient.get('/farm-lists/:farmListId', {
      path: {
        farmListId,
      },
    });
    return data;
  };

  const { mutate: addTileToFarmList } = useMutation({
    mutationFn: async ({ farmListId, tileId }: FarmListTile) => {
      await apiClient.post('/farm-lists/:farmListId/tiles', {
        path: {
          farmListId,
        },
        body: { tileId },
      });
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [[farmListsCacheKey]]);
    },
  });

  const { mutate: removeTileFromFarmList } = useMutation({
    mutationFn: async ({ farmListId, tileId }: FarmListTile) => {
      await apiClient.delete('/farm-lists/:farmListId/tiles/:tileId', {
        path: {
          farmListId,
          tileId,
        },
      });
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [[farmListsCacheKey]]);
    },
  });

  return {
    farmLists,
    createFarmList,
    deleteFarmList,
    updateFarmList,
    renameFarmList,
    getFarmList,
    addTileToFarmList,
    removeTileFromFarmList,
  };
};
