import { use, useCallback } from 'react';
import { MAX_BUILDING_QUEUE_LENGTH } from '@pillage-first/game-assets/utils/buildings';
import {
  type BuildingUpgradeQueueEntry,
  CurrentVillageBuildingQueueContext,
} from 'app/(game)/(...village-slug)/providers/current-village-building-queue-context';
import { useTribe } from '../use-tribe';
import { useCancelConstruction } from './use-cancel-construction';
import { useScheduledBuildingUpgrades } from './use-scheduled-building-upgrades';

export const useConstructionQueue = () => {
  const { buildingUpgradeEvents } = use(CurrentVillageBuildingQueueContext);
  const tribe = useTribe();
  const { mutate: cancelConstruction } = useCancelConstruction();
  const { cancelScheduledBuildingUpgrade, reorderScheduledBuildingUpgrades } =
    useScheduledBuildingUpgrades();

  const getSlots = (events = buildingUpgradeEvents) => {
    const availableSlotsCount = tribe === 'romans' ? 2 : 1;
    // Older game worlds can have more entries than the current queue limit.
    const emptySlotsCount = Math.max(
      0,
      MAX_BUILDING_QUEUE_LENGTH - events.length,
    );

    return [
      ...events.map((event) => ({ type: 'building' as const, event })),
      ...Array.from({ length: emptySlotsCount }, (_, index) => {
        const slotIndex = events.length + index;

        return {
          type: 'empty',
          id: `empty-slot-${slotIndex}`,
          status: slotIndex < availableSlotsCount ? 'free' : 'locked',
        } as const;
      }),
    ];
  };

  const cancelBuildingUpgradeQueueEntry = useCallback(
    (buildingEvent: BuildingUpgradeQueueEntry) => {
      if (buildingEvent.type === 'scheduledBuildingUpgrade') {
        cancelScheduledBuildingUpgrade({
          scheduledUpgradeId: buildingEvent.id,
        });
        return;
      }

      cancelConstruction({ eventId: buildingEvent.id });
    },
    [cancelConstruction, cancelScheduledBuildingUpgrade],
  );

  return {
    buildingUpgradeEvents,
    getSlots,
    cancelBuildingUpgradeQueueEntry,
    reorderScheduledBuildingUpgrades,
  };
};
