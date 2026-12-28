import { calculateGatherersHutGatheringResources } from '@pillage-first/game-assets/utils/gatherers-hut';
import type { VillageStorageResourceDto } from '@pillage-first/types/dtos/village';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import type { Resource, Resources } from '@pillage-first/types/models/resource';
import { getTroopAmount } from '@pillage-first/types/models/troop';
import { calculateCurrentAmount } from '@pillage-first/utils/game/calculate-current-resources';

export type StorageDelivery = {
  source: keyof VillageStorageResourceDto['incoming'];
  arrivesAt: number;
  resources: Resources;
};

type StorageDeliveryEvent =
  | Pick<
      GameEvent<'gatherersHutGatheringTrip'>,
      'type' | 'resolvesAt' | 'troops'
    >
  | Pick<GameEvent<'resourceTransfer'>, 'type' | 'resolvesAt' | 'resources'>
  | Pick<GameEvent<'troopMovementReturn'>, 'type' | 'resolvesAt' | 'loot'>;

// Events are scoped to the village and destination by the storage query.
export const getStorageDeliveries = (
  events: StorageDeliveryEvent[],
): StorageDelivery[] => {
  const deliveries: StorageDelivery[] = [];

  for (const event of events) {
    let source: StorageDelivery['source'];
    let resources: Resources;

    switch (event.type) {
      case 'gatherersHutGatheringTrip': {
        const troopAmount = getTroopAmount(event.troops);

        source = 'gathering';
        const [wood, clay, iron, wheat] =
          calculateGatherersHutGatheringResources(troopAmount);
        resources = { wood, clay, iron, wheat };
        break;
      }
      case 'resourceTransfer': {
        source = 'marketplace';
        resources = event.resources;
        break;
      }
      case 'troopMovementReturn': {
        if (!event.loot) {
          continue;
        }

        const [wood, clay, iron, wheat] = event.loot;
        source = 'troops';
        resources = { wood, clay, iron, wheat };
        break;
      }
    }

    if (!Object.values(resources).some((amount) => amount > 0)) {
      continue;
    }

    deliveries.push({
      source,
      arrivesAt: event.resolvesAt,
      resources,
    });
  }

  return deliveries.toSorted((a, b) => a.arrivesAt - b.arrivesAt);
};

export const getStorageBoundaryTime = (
  resource: Resource,
  stored: number,
  capacity: number,
  hourlyProduction: number,
  deliveries: readonly StorageDelivery[],
  now: number,
): number | null => {
  const rate = hourlyProduction / 3_600_000;
  const isDepleting = rate < 0;
  let amount = Math.min(capacity, Math.max(0, stored));
  let time = now;

  const boundaryTime = () => {
    if (isDepleting) {
      return time + amount / -rate;
    }

    if (amount >= capacity) {
      return time;
    }

    return rate > 0 ? time + (capacity - amount) / rate : null;
  };

  for (const delivery of deliveries) {
    if (delivery.arrivesAt <= now) {
      continue;
    }

    const boundary = boundaryTime();

    if (boundary !== null && boundary <= delivery.arrivesAt) {
      return boundary;
    }

    const { currentAmount } = calculateCurrentAmount({
      lastKnownResourceAmount: amount,
      lastUpdatedAt: time,
      hourlyProduction,
      storageCapacity: capacity,
      timestamp: delivery.arrivesAt,
    });

    amount = Math.min(capacity, currentAmount + delivery.resources[resource]);

    // Deliveries save whole units and restart production at their arrival time.
    time = delivery.arrivesAt;
  }

  return boundaryTime();
};
