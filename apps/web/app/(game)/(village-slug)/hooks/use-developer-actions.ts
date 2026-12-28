import { useMutation } from '@tanstack/react-query';
import { use } from 'react';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useHero } from 'app/(game)/(village-slug)/hooks/use-hero';
import { VillageSlugContext } from 'app/(game)/(village-slug)/providers/village-slug-context';
import {
  culturePointsCacheKey,
  currentVillageCacheKey,
  developerSettingsCacheKey,
  effectsCacheKey,
  heroCacheKey,
  heroInventoryCacheKey,
  heroLoadoutCacheKey,
  loyaltyCacheKey,
  villageCelebrationCacheKey,
  villageTroopsCacheKey,
} from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api-context';
import type {
  ApiPathParams,
  ApiRequestBody,
} from 'app/(game)/providers/utils/typed-api-client';
import { invalidateQueries } from 'app/utils/react-query';

type SettingsPath = '/developer-settings/:developerSettingName';
type UpdateDeveloperSettingArgs = ApiPathParams<'patch', SettingsPath> &
  ApiRequestBody<'patch', SettingsPath>;
export const resourceAdjustmentAmounts = [100, 1000, 10_000] as const;
type ResourcesPath = '/developer/villages/:villageId/resources';
type UpdateVillageResourcesArgs = ApiPathParams<'patch', ResourcesPath> &
  ApiRequestBody<'patch', ResourcesPath> & {
    amount: (typeof resourceAdjustmentAmounts)[number];
  };
type SpawnHeroItemArgs = ApiRequestBody<
  'patch',
  '/developer/heroes/:heroId/spawn-item'
>;
type AdjustLoyaltyArgs = ApiRequestBody<
  'patch',
  '/developer/tiles/:tileId/loyalty'
>;
type AdjustCulturePointsArgs = ApiRequestBody<
  'patch',
  '/developer/me/culture-points'
>;

export const useDeveloperActions = () => {
  const { apiClient } = use(ApiContext);
  const { villageSlug } = use(VillageSlugContext);
  const { hero } = useHero();
  const { currentVillage } = useCurrentVillage();

  const { mutate: updateDeveloperSetting } = useMutation<
    void,
    Error,
    UpdateDeveloperSettingArgs
  >({
    mutationFn: async ({ developerSettingName, value }) => {
      await apiClient.patch('/developer-settings/:developerSettingName', {
        path: {
          developerSettingName,
        },
        body: {
          value,
        },
      });
    },
    onSuccess: async (
      _,
      { developerSettingName },
      _onMutateResult,
      context,
    ) => {
      await invalidateQueries(context, [
        [developerSettingsCacheKey],
        ...(developerSettingName === 'isInstantCelebrationsEnabled'
          ? [[villageCelebrationCacheKey]]
          : []),
      ]);
    },
  });

  const { mutate: updateVillageResources } = useMutation<
    void,
    Error,
    UpdateVillageResourcesArgs
  >({
    mutationFn: async ({ villageId, resource, amount, direction }) => {
      await apiClient.patch('/developer/villages/:villageId/resources', {
        path: {
          villageId,
        },
        body: {
          resource,
          amount,
          direction,
        },
      });
    },
    onSuccess: async (_, _args, _onMutateResult, context) => {
      await invalidateQueries(context, [[currentVillageCacheKey, villageSlug]]);
    },
  });

  const { mutate: adjustCulturePoints } = useMutation<
    void,
    Error,
    AdjustCulturePointsArgs
  >({
    mutationFn: async ({ amount }) => {
      await apiClient.patch('/developer/me/culture-points', {
        body: { amount },
      });
    },
    onSuccess: async (_, _args, _onMutateResult, context) => {
      await invalidateQueries(context, [[culturePointsCacheKey]]);
    },
  });

  const { mutate: spawnHeroItem } = useMutation<void, Error, SpawnHeroItemArgs>(
    {
      mutationFn: async ({ itemId, amount }) => {
        await apiClient.patch('/developer/heroes/:heroId/spawn-item', {
          path: {
            heroId: hero.id,
          },
          body: {
            itemId,
            amount,
          },
        });
      },
      onSuccess: async (_, _args, _onMutateResult, context) => {
        await invalidateQueries(context, [
          [heroLoadoutCacheKey],
          [heroInventoryCacheKey],
        ]);
      },
    },
  );

  const { mutate: incrementHeroAdventurePoints } = useMutation<void>({
    mutationFn: async () => {
      await apiClient.patch(
        '/developer/heroes/:heroId/increment-adventure-points',
        {
          path: {
            heroId: hero.id,
          },
        },
      );
    },
    onSuccess: async (_, _args, _onMutateResult, context) => {
      await invalidateQueries(context, [['adventure-points']]);
    },
  });

  const { mutate: levelUpHero } = useMutation<void>({
    mutationFn: async () => {
      await apiClient.patch('/developer/heroes/:heroId/level-up', {
        path: {
          heroId: hero.id,
        },
      });
    },
    onSuccess: async (_, _args, _onMutateResult, context) => {
      await invalidateQueries(context, [[heroCacheKey]]);
    },
  });

  const { mutate: killHero } = useMutation<void>({
    mutationFn: async () => {
      await apiClient.patch('/developer/heroes/:heroId/kill', {
        path: {
          heroId: hero.id,
        },
      });
    },
    onSuccess: async (_, _args, _onMutateResult, context) => {
      await invalidateQueries(context, [
        [heroCacheKey],
        [villageTroopsCacheKey, currentVillage.tileId],
        [effectsCacheKey, currentVillage.tileId],
      ]);
    },
  });

  const { mutate: adjustLoyalty } = useMutation<void, Error, AdjustLoyaltyArgs>(
    {
      mutationFn: async ({ amount }) => {
        await apiClient.patch('/developer/tiles/:tileId/loyalty', {
          path: { tileId: currentVillage.tileId },
          body: { amount },
        });
      },
      onSuccess: async (_, _args, _onMutateResult, context) => {
        await invalidateQueries(context, [[loyaltyCacheKey]]);
      },
    },
  );

  return {
    adjustCulturePoints,
    updateDeveloperSetting,
    updateVillageResources,
    spawnHeroItem,
    levelUpHero,
    incrementHeroAdventurePoints,
    killHero,
    adjustLoyalty,
  };
};
