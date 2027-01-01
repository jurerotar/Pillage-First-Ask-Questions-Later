import { useQuery } from '@tanstack/react-query';
import { use, useMemo } from 'react';
import { CurrentVillageBuildingQueueContext } from '../../providers/current-village-building-queue-context';
import { projectScheduledBuildingUpgradesReadiness } from '../../utils/construction-readiness';
import { useComputedEffect } from '../use-computed-effect';
import { useDeveloperSettings } from '../use-developer-settings';
import { useTribe } from '../use-tribe';
import { useVillageStorageOptions } from '../use-village-storage-options';
import type { ScheduledBuildingUpgrade } from './use-scheduled-building-upgrades';

export const useConstructionReadiness = (
  ordered?: ScheduledBuildingUpgrade[],
) => {
  const { buildingUpgradeEvents } = use(CurrentVillageBuildingQueueContext);
  const tribe = useTribe();
  const { total: buildingDurationModifier } =
    useComputedEffect('buildingDuration');
  const { developerSettings } = useDeveloperSettings();

  const { activeUpgrades, scheduledUpgrades } = useMemo(() => {
    const activeUpgrades = [];
    const scheduledUpgrades: ScheduledBuildingUpgrade[] = [];

    for (const event of buildingUpgradeEvents) {
      if (event.type === 'scheduledBuildingUpgrade') {
        scheduledUpgrades.push(event);
      } else {
        activeUpgrades.push({
          buildingFieldId: event.buildingFieldId,
          endsAt: event.startsAt + event.duration,
        });
      }
    }

    return { activeUpgrades, scheduledUpgrades: ordered ?? scheduledUpgrades };
  }, [buildingUpgradeEvents, ordered]);

  const enabled = scheduledUpgrades.length > 0;
  const { data: storage } = useQuery({
    ...useVillageStorageOptions(),
    enabled,
  });

  // Start times are fixed by the active builds. Storage invalidations and
  // queue changes update the projection without a per-second subscription.
  return useMemo(() => {
    if (!enabled || !storage) {
      return null;
    }

    const {
      storedAmounts,
      effectiveUpdates,
      capacity,
      hourlyProduction,
      deliveries,
    } = storage.projection;

    return projectScheduledBuildingUpgradesReadiness({
      activeUpgrades,
      scheduledUpgrades,
      tribe,
      buildingDurationModifier,
      baseResources: storedAmounts,
      effectiveUpdates,
      hourlyProduction,
      deliveries,
      warehouseCapacity: capacity.wood,
      granaryCapacity: capacity.wheat,
      now: storage.calculatedAt,
      isFreeBuildingConstructionEnabled:
        developerSettings.isFreeBuildingConstructionEnabled,
      isInstantBuildingConstructionEnabled:
        developerSettings.isInstantBuildingConstructionEnabled,
    });
  }, [
    enabled,
    storage,
    activeUpgrades,
    scheduledUpgrades,
    tribe,
    buildingDurationModifier,
    developerSettings,
  ]);
};
