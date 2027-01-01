import {
  calculateBuildingCostForLevel,
  calculateBuildingDurationForLevel,
} from '@pillage-first/game-assets/utils/buildings';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import type { Resources } from '@pillage-first/types/models/resource';
import type { Tribe } from '@pillage-first/types/models/tribe';
import { calculateCurrentAmount } from '@pillage-first/utils/game/calculate-current-resources';
import type { ScheduledBuildingUpgrade } from '../hooks/construction/use-scheduled-building-upgrades';

type IncomingDelivery = { arrivesAt: number; resources: Resources };

type ScheduledBuildingUpgradeReadinessStatus =
  'ready' | 'missing-resources' | 'cancelled-by-earlier-upgrade';

export type ScheduledBuildingUpgradeReadiness = {
  id: ScheduledBuildingUpgrade['id'];
  status: ScheduledBuildingUpgradeReadinessStatus;
  startsAt: number;
  projectedResourcesAtStart: Resources;
  missingResources: [number, number, number, number];
  // Arrival of the last delivery this upgrade cannot start without.
  reliesOnDeliveryAt?: number;
  // First delivery of a missing resource that arrives after the slot opens.
  lateDelivery?: {
    resources: [number, number, number, number];
    lateBy: number;
  };
};

type ActiveBuildingUpgradeSlot = {
  buildingFieldId: BuildingField['id'];
  endsAt: number;
};

type ProjectScheduledBuildingUpgradesReadinessArgs = {
  activeUpgrades: ActiveBuildingUpgradeSlot[];
  scheduledUpgrades: ScheduledBuildingUpgrade[];
  tribe: Tribe;
  baseResources: Resources;
  effectiveUpdates: Resources;
  hourlyProduction: Resources;
  warehouseCapacity: number;
  granaryCapacity: number;
  buildingDurationModifier: number;
  // Sorted by arrival.
  deliveries?: IncomingDelivery[];
  now: number;
  isFreeBuildingConstructionEnabled?: boolean;
  isInstantBuildingConstructionEnabled?: boolean;
};

type ResourceChange = {
  timestamp: number;
  resources: Resources;
};

type StorageSnapshot = Pick<
  ProjectScheduledBuildingUpgradesReadinessArgs,
  | 'baseResources'
  | 'effectiveUpdates'
  | 'hourlyProduction'
  | 'warehouseCapacity'
  | 'granaryCapacity'
>;

const projectResourcesAt = (
  {
    baseResources,
    effectiveUpdates,
    hourlyProduction,
    warehouseCapacity,
    granaryCapacity,
  }: StorageSnapshot,
  changes: ResourceChange[],
  timestamp: number,
): Resources => {
  const projectResource = (resource: keyof Resources): number => {
    const storageCapacity =
      resource === 'wheat' ? granaryCapacity : warehouseCapacity;
    const production = hourlyProduction[resource];
    let amount = baseResources[resource];
    let lastUpdatedAt = effectiveUpdates[resource];

    const amountAt = (time: number) => {
      // Leaving out a delivery can put storage in debt. Consumption must not
      // reset that debt to zero.
      if (amount < 0 && production < 0) {
        return amount;
      }

      return calculateCurrentAmount({
        lastKnownResourceAmount: amount,
        lastUpdatedAt,
        hourlyProduction: production,
        storageCapacity,
        timestamp: time,
      }).currentAmount;
    };

    for (const change of changes) {
      if (change.timestamp < lastUpdatedAt) {
        continue;
      }

      amount = Math.min(
        storageCapacity,
        amountAt(change.timestamp) + change.resources[resource],
      );
      lastUpdatedAt = change.timestamp;
    }

    return amountAt(timestamp);
  };

  return {
    wood: projectResource('wood'),
    clay: projectResource('clay'),
    iron: projectResource('iron'),
    wheat: projectResource('wheat'),
  };
};

const getMissingResources = (
  [wood, clay, iron, wheat]: number[],
  available: Resources,
): [number, number, number, number] => {
  return [
    Math.max(0, wood - available.wood),
    Math.max(0, clay - available.clay),
    Math.max(0, iron - available.iron),
    Math.max(0, wheat - available.wheat),
  ];
};

const hasAny = (amounts: number[]) => {
  return amounts.some((amount) => amount > 0);
};

const getLateDelivery = (
  deliveries: IncomingDelivery[],
  missingResources: [number, number, number, number],
  startsAt: number,
): ScheduledBuildingUpgradeReadiness['lateDelivery'] => {
  const [wood, clay, iron, wheat] = missingResources;

  for (const { arrivesAt, resources } of deliveries) {
    if (arrivesAt < startsAt) {
      continue;
    }

    const missingResourcesDelivered: [number, number, number, number] = [
      wood > 0 ? resources.wood : 0,
      clay > 0 ? resources.clay : 0,
      iron > 0 ? resources.iron : 0,
      wheat > 0 ? resources.wheat : 0,
    ];

    if (hasAny(missingResourcesDelivered)) {
      return {
        resources: missingResourcesDelivered,
        lateBy: arrivesAt - startsAt,
      };
    }
  }

  return undefined;
};

const createDeliveryProjection = (
  storage: StorageSnapshot,
  deliveries: IncomingDelivery[],
  spending: ResourceChange[],
) => {
  const latestUpdate = Math.max(...Object.values(storage.effectiveUpdates));
  const pendingDeliveries = deliveries.filter(
    ({ arrivesAt }) => arrivesAt > latestUpdate,
  );

  // Starts are processed chronologically. Cache each delivery once so checking
  // which arrival makes an upgrade affordable never replays earlier deliveries.
  const snapshots: {
    storage: StorageSnapshot;
    spentCount: number;
    arrivesAt?: number;
  }[] = [{ storage, spentCount: 0 }];

  const projectAt = (snapshot: (typeof snapshots)[number], timestamp: number) =>
    projectResourcesAt(
      snapshot.storage,
      spending.slice(snapshot.spentCount),
      timestamp,
    );

  let deliveryIndex = 0;

  const getResourcesAtStart = (startsAt: number) => {
    // An upgrade is cancelled if it cannot be paid for when its slot opens, so
    // later deliveries do not help.
    while (
      deliveryIndex < pendingDeliveries.length &&
      pendingDeliveries[deliveryIndex].arrivesAt < startsAt
    ) {
      const { arrivesAt, resources } = pendingDeliveries[deliveryIndex++];
      const previous = snapshots[snapshots.length - 1];
      const changes = spending.slice(previous.spentCount);
      changes.push({ timestamp: arrivesAt, resources });

      snapshots.push({
        storage: {
          ...storage,
          baseResources: projectResourcesAt(
            previous.storage,
            changes,
            arrivesAt,
          ),
          effectiveUpdates: {
            wood: arrivesAt,
            clay: arrivesAt,
            iron: arrivesAt,
            wheat: arrivesAt,
          },
        },
        spentCount: spending.length,
        arrivesAt,
      });
    }

    return projectAt(snapshots[snapshots.length - 1], startsAt);
  };

  const getRequiredDeliveryTime = (cost: number[], startsAt: number) => {
    if (snapshots.length === 1) {
      return undefined;
    }

    for (const snapshot of snapshots) {
      const available = projectAt(snapshot, startsAt);

      if (!hasAny(getMissingResources(cost, available))) {
        return snapshot.arrivesAt;
      }
    }

    return undefined;
  };

  return { getResourcesAtStart, getRequiredDeliveryTime, pendingDeliveries };
};

export const projectScheduledBuildingUpgradesReadiness = ({
  activeUpgrades,
  scheduledUpgrades,
  tribe,
  baseResources,
  effectiveUpdates,
  hourlyProduction,
  warehouseCapacity,
  granaryCapacity,
  buildingDurationModifier,
  deliveries = [],
  now,
  isFreeBuildingConstructionEnabled = false,
  isInstantBuildingConstructionEnabled = false,
}: ProjectScheduledBuildingUpgradesReadinessArgs): Map<
  ScheduledBuildingUpgrade['id'],
  ScheduledBuildingUpgradeReadiness
> => {
  const readinessById = new Map<
    ScheduledBuildingUpgrade['id'],
    ScheduledBuildingUpgradeReadiness
  >();

  if (scheduledUpgrades.length === 0) {
    return readinessById;
  }

  const cancelledFieldIds = new Set<BuildingField['id']>();

  const storage: StorageSnapshot = {
    baseResources,
    effectiveUpdates,
    hourlyProduction,
    warehouseCapacity,
    granaryCapacity,
  };

  const spending: ResourceChange[] = [];
  const { getResourcesAtStart, getRequiredDeliveryTime, pendingDeliveries } =
    createDeliveryProjection(storage, deliveries, spending);

  // Romans have separate resource and village slots, but share one stockpile.
  const slot = (fieldId: number) =>
    tribe === 'romans' && fieldId > 18 ? 1 : 0;
  const availableAt = [now, now];

  for (const active of activeUpgrades) {
    const index = slot(active.buildingFieldId);
    availableAt[index] = Math.max(availableAt[index], active.endsAt);
  }

  const pending = [...scheduledUpgrades];

  while (pending.length) {
    // Break simultaneous starts in queue order, including during drag previews.
    const earliestStart = Math.min(...availableAt);
    const next = pending.findIndex(
      (item) => availableAt[slot(item.buildingFieldId)] === earliestStart,
    );
    const [upgrade] = pending.splice(next === -1 ? 0 : next, 1);
    const index = slot(upgrade.buildingFieldId);
    const startsAt = availableAt[index];

    const projectedResourcesAtStart = getResourcesAtStart(startsAt);

    if (cancelledFieldIds.has(upgrade.buildingFieldId)) {
      readinessById.set(upgrade.id, {
        id: upgrade.id,
        status: 'cancelled-by-earlier-upgrade',
        startsAt,
        projectedResourcesAtStart,
        missingResources: [0, 0, 0, 0],
      });
      continue;
    }

    const cost = isFreeBuildingConstructionEnabled
      ? [0, 0, 0, 0]
      : calculateBuildingCostForLevel(upgrade.buildingId, upgrade.level);

    const missingResources = getMissingResources(
      cost,
      projectedResourcesAtStart,
    );

    if (hasAny(missingResources)) {
      const lateDelivery = getLateDelivery(
        pendingDeliveries,
        missingResources,
        startsAt,
      );

      cancelledFieldIds.add(upgrade.buildingFieldId);
      readinessById.set(upgrade.id, {
        id: upgrade.id,
        status: 'missing-resources',
        startsAt,
        projectedResourcesAtStart,
        missingResources,
        ...(lateDelivery && { lateDelivery }),
      });
      continue;
    }

    const reliesOnDeliveryAt = getRequiredDeliveryTime(cost, startsAt);

    if (!isFreeBuildingConstructionEnabled) {
      const [wood, clay, iron, wheat] = cost;
      spending.push({
        timestamp: startsAt,
        resources: { wood: -wood, clay: -clay, iron: -iron, wheat: -wheat },
      });
    }

    const duration = isInstantBuildingConstructionEnabled
      ? 0
      : calculateBuildingDurationForLevel(upgrade.buildingId, upgrade.level) *
        buildingDurationModifier;

    availableAt[index] = startsAt + duration;

    readinessById.set(upgrade.id, {
      id: upgrade.id,
      status: 'ready',
      startsAt,
      projectedResourcesAtStart,
      missingResources: [0, 0, 0, 0],
      ...(reliesOnDeliveryAt !== undefined && { reliesOnDeliveryAt }),
    });
  }

  return readinessById;
};
