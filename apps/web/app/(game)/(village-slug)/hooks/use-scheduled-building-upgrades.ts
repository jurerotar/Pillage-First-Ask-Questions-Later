import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { use } from 'react';
import type { ScheduledBuildingUpgradeDto } from '@pillage-first/types/dtos/village';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import {
  currentVillageCacheKey,
  eventsCacheKey,
  questsCacheKey,
  scheduledBuildingUpgradesCacheKey,
} from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api-context';
import { invalidateQueries } from 'app/utils/react-query';

export type ScheduledBuildingUpgrade = ScheduledBuildingUpgradeDto & {
  type: 'scheduledBuildingUpgrade';
  previousLevel: ScheduledBuildingUpgradeDto['level'];
};

export const useScheduledBuildingUpgrades = () => {
  const { apiClient } = use(ApiContext);
  const { currentVillage } = useCurrentVillage();

  const { data: scheduledBuildingUpgradeRows } = useSuspenseQuery({
    queryKey: [scheduledBuildingUpgradesCacheKey, currentVillage.id],
    queryFn: async () => {
      const { data } = await apiClient.get(
        '/villages/:villageId/scheduled-building-upgrades',
        {
          path: { villageId: currentVillage.id },
        },
      );

      return data;
    },
  });

  const scheduledBuildingUpgrades: ScheduledBuildingUpgrade[] =
    scheduledBuildingUpgradeRows.map((upgrade) => ({
      ...upgrade,
      type: 'scheduledBuildingUpgrade',
      previousLevel: upgrade.level - 1,
    }));

  const { mutate: scheduleBuildingUpgrade } = useMutation<
    void,
    Error,
    Pick<
      ScheduledBuildingUpgradeDto,
      'buildingId' | 'buildingFieldId' | 'level'
    >
  >({
    mutationFn: async (body) => {
      await apiClient.post('/villages/:villageId/scheduled-building-upgrades', {
        path: { villageId: currentVillage.id },
        body,
      });
    },
    onSuccess: async (_data, _variables, _onMutateResult, context) => {
      await invalidateQueries(context, [
        [questsCacheKey, currentVillage.id],
        [scheduledBuildingUpgradesCacheKey, currentVillage.id],
        [eventsCacheKey, 'buildingLevelChange', currentVillage.id],
        [currentVillageCacheKey, currentVillage.slug],
      ]);
    },
  });

  const { mutate: cancelScheduledBuildingUpgrade } = useMutation<
    void,
    Error,
    { scheduledUpgradeId: ScheduledBuildingUpgradeDto['id'] }
  >({
    mutationFn: async ({ scheduledUpgradeId }) => {
      await apiClient.delete(
        '/villages/:villageId/scheduled-building-upgrades/:scheduledUpgradeId',
        {
          path: {
            villageId: currentVillage.id,
            scheduledUpgradeId,
          },
        },
      );
    },
    onSuccess: async (_data, _variables, _onMutateResult, context) => {
      await invalidateQueries(context, [
        [questsCacheKey, currentVillage.id],
        [scheduledBuildingUpgradesCacheKey, currentVillage.id],
        [eventsCacheKey, 'buildingLevelChange', currentVillage.id],
        [currentVillageCacheKey, currentVillage.slug],
      ]);
    },
  });

  const { mutate: reorderScheduledBuildingUpgrades } = useMutation<
    void,
    Error,
    { scheduledUpgradeIds: ScheduledBuildingUpgradeDto['id'][] }
  >({
    mutationFn: async (body) => {
      await apiClient.patch(
        '/villages/:villageId/scheduled-building-upgrades',
        {
          path: { villageId: currentVillage.id },
          body,
        },
      );
    },
    onSuccess: async (_data, _variables, _onMutateResult, context) => {
      await invalidateQueries(context, [
        [scheduledBuildingUpgradesCacheKey, currentVillage.id],
      ]);
    },
  });

  return {
    scheduledBuildingUpgrades,
    scheduleBuildingUpgrade,
    cancelScheduledBuildingUpgrade,
    reorderScheduledBuildingUpgrades,
  };
};
