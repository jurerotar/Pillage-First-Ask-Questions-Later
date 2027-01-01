import type { Resources } from '@pillage-first/types/models/resource';
import { calculateCurrentAmount } from '@pillage-first/utils/game/calculate-current-resources';
import { emptyResources, getTotalResources, resourceTypes } from './resources';

// The target keeps producing while the player reviews and confirms, so a fill
// leaves this much production spare instead of overflowing on the next tick.
const FILL_HEADROOM_MS = 2 * 60_000;

export type TargetRoom = {
  capacity: Resources;
  fillRoom: Resources;
  // Space set aside for deliveries that land after this one.
  reserved: Resources;
  room: Resources;
};

type GetTargetRoomArgs = {
  arrivesAt: number;
  capacity: Resources;
  deliveries: readonly { arrivesAt: number; resources: Resources }[];
  hourlyProduction: Resources;
  storedAmounts: Resources;
  effectiveUpdates: Resources;
};

export const getTargetRoom = (args: GetTargetRoomArgs): TargetRoom => {
  const { reserved, room } = getRoomAt(args);
  const { room: laterRoom } = getRoomAt({
    ...args,
    arrivesAt: args.arrivesAt + FILL_HEADROOM_MS,
  });
  const fillRoom = { ...emptyResources };

  for (const resource of resourceTypes) {
    fillRoom[resource] = Math.min(room[resource], laterRoom[resource]);
  }

  return { capacity: args.capacity, fillRoom, reserved, room };
};

// Follows the server: each delivery is capped by storage when it lands, then
// production restarts from that moment.
const getRoomAt = ({
  arrivesAt,
  capacity,
  deliveries,
  hourlyProduction,
  storedAmounts,
  effectiveUpdates,
}: GetTargetRoomArgs): Pick<TargetRoom, 'reserved' | 'room'> => {
  const reserved = { ...emptyResources };
  const room = { ...emptyResources };

  // The storage endpoint returns pending deliveries in arrival order.
  for (const resource of resourceTypes) {
    let amount = storedAmounts[resource];
    let updatedAt = effectiveUpdates[resource];

    const getAmountAt = (timestamp: number) =>
      calculateCurrentAmount({
        lastKnownResourceAmount: amount,
        lastUpdatedAt: updatedAt,
        hourlyProduction: hourlyProduction[resource],
        storageCapacity: capacity[resource],
        timestamp,
      }).currentAmount;

    for (const delivery of deliveries) {
      if (delivery.arrivesAt <= effectiveUpdates[resource]) {
        continue;
      }

      if (delivery.arrivesAt > arrivesAt) {
        reserved[resource] += delivery.resources[resource];
        continue;
      }

      amount = Math.min(
        capacity[resource],
        getAmountAt(delivery.arrivesAt) + delivery.resources[resource],
      );
      updatedAt = delivery.arrivesAt;
    }

    room[resource] = Math.max(
      0,
      Math.floor(
        capacity[resource] - getAmountAt(arrivesAt) - reserved[resource],
      ),
    );
  }

  return { reserved, room };
};

export const getOverflow = (
  selectedResources: Resources,
  room: Resources,
): Resources => {
  const overflow = { ...emptyResources };

  for (const resource of resourceTypes) {
    overflow[resource] = Math.max(
      0,
      selectedResources[resource] - room[resource],
    );
  }

  return overflow;
};

type GetFillAllocationArgs = {
  availableResources: Resources;
  targetRoom: Pick<TargetRoom, 'capacity' | 'fillRoom'>;
  totalCapacity: number;
};

// When merchants can't carry everything that fits, the resources that will be
// lowest at the target, relative to its storage, are topped up first.
export const getFillAllocation = ({
  availableResources,
  targetRoom: { capacity, fillRoom },
  totalCapacity,
}: GetFillAllocationArgs): Resources => {
  const limits = { ...emptyResources };

  for (const resource of resourceTypes) {
    limits[resource] = Math.max(
      0,
      Math.floor(Math.min(availableResources[resource], fillRoom[resource])),
    );
  }

  if (getTotalResources(limits) <= totalCapacity) {
    return limits;
  }

  const getAllocationAtLevel = (level: number) => {
    const allocation = { ...emptyResources };

    for (const resource of resourceTypes) {
      const stored = capacity[resource] - fillRoom[resource];

      allocation[resource] = Math.min(
        limits[resource],
        Math.max(0, Math.floor(level * capacity[resource] - stored)),
      );
    }

    return allocation;
  };

  let low = 0;
  let high = 1;

  for (let step = 0; step < 50; step++) {
    const middle = (low + high) / 2;

    if (getTotalResources(getAllocationAtLevel(middle)) <= totalCapacity) {
      low = middle;
    } else {
      high = middle;
    }
  }

  const allocation = getAllocationAtLevel(low);
  let remaining = totalCapacity - getTotalResources(allocation);

  // Rounding down leaves at most a few units over.
  for (const resource of resourceTypes) {
    const extra = Math.min(remaining, limits[resource] - allocation[resource]);
    allocation[resource] += extra;
    remaining -= extra;
  }

  return allocation;
};
