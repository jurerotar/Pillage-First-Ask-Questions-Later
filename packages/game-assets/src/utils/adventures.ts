import { prngMulberry32 } from 'ts-seedrandom';
import type { Server } from '@pillage-first/types/models/server';
import { seededRandomIntFromInterval } from '@pillage-first/utils/random';

const SHORTEST_ADVENTURE_IN_SECONDS = 8 * 60;
const LONGEST_ADVENTURE_IN_SECONDS = 12 * 60;

export const calculateAdventureHealthLoss = (damageReduction: number) => {
  return Math.max(0, 5 - damageReduction);
};

export const getAdventureDuration = (
  seed: Server['seed'],
  completedAdventures: number,
  serverSpeed: Server['configuration']['speed'],
): number => {
  const adventurePrng = prngMulberry32(`${seed}${completedAdventures}`);
  const adventureDuration = seededRandomIntFromInterval(
    adventurePrng,
    SHORTEST_ADVENTURE_IN_SECONDS,
    LONGEST_ADVENTURE_IN_SECONDS,
  );

  return Math.round((adventureDuration * 1000) / serverSpeed);
};

const HOUR_IN_MS = 60 * 60 * 1000;
const WEEK_IN_MS = 7 * 24 * HOUR_IN_MS;
const MONTH_IN_MS = 30 * 24 * HOUR_IN_MS;

export const getAdventurePointTimings = (
  serverSpeed: Server['configuration']['speed'],
) => {
  return {
    weekDuration: WEEK_IN_MS / serverSpeed,
    monthDuration: MONTH_IN_MS / serverSpeed,
    firstPhaseDuration: Math.trunc((8 / serverSpeed) * HOUR_IN_MS),
    secondPhaseDuration: Math.trunc((16 / serverSpeed) * HOUR_IN_MS),
    thirdPhaseDuration: Math.trunc((24 / serverSpeed) * HOUR_IN_MS),
  };
};

/**
 * Calculates adventure point increase frequency based on the world's age in game time.
 *
 * - If server duration is less than 1 week: 1 point every 8 hours
 * - If server duration is between 1 week and 1 month: 1 point every 16 hours
 * - From 1 month onwards: 1 point every 24 hours
 *
 * The result is returned in real-time milliseconds.
 */
export const calculateAdventurePointIncreaseEventDuration = (
  createdAt: number,
  serverSpeed: Server['configuration']['speed'],
): number => {
  const {
    weekDuration,
    monthDuration,
    firstPhaseDuration,
    secondPhaseDuration,
    thirdPhaseDuration,
  } = getAdventurePointTimings(serverSpeed);

  const serverAgeMs = Date.now() - createdAt;

  if (serverAgeMs < weekDuration) {
    return firstPhaseDuration;
  }

  if (serverAgeMs < monthDuration) {
    return secondPhaseDuration;
  }

  return thirdPhaseDuration;
};

const countCompletedIntervalsInSegment = (
  segmentStartAt: number,
  segmentEndAt: number,
  intervalDuration: number,
  fromTimestamp: number,
  toTimestamp: number,
): number => {
  const effectiveFrom = Math.max(fromTimestamp, segmentStartAt);
  const effectiveTo = Math.min(toTimestamp, segmentEndAt);

  if (effectiveTo <= effectiveFrom) {
    return 0;
  }

  const firstCompletedIntervalIndex =
    Math.floor((effectiveFrom - segmentStartAt) / intervalDuration) + 1;
  const lastCompletedIntervalIndex = Math.floor(
    (effectiveTo - segmentStartAt) / intervalDuration,
  );

  return Math.max(
    0,
    lastCompletedIntervalIndex - firstCompletedIntervalIndex + 1,
  );
};

const getAdventurePointIncreaseSchedule = (
  createdAt: number,
  serverSpeed: Server['configuration']['speed'],
) => {
  const {
    weekDuration,
    monthDuration,
    firstPhaseDuration,
    secondPhaseDuration,
    thirdPhaseDuration,
  } = getAdventurePointTimings(serverSpeed);

  const secondPhaseStartAt = createdAt + weekDuration;
  const secondPhaseLength = monthDuration - weekDuration;

  // Let the last 16-hour interval finish if it crosses the month boundary.
  const thirdPhaseStartAt =
    secondPhaseStartAt +
    Math.ceil(secondPhaseLength / secondPhaseDuration) * secondPhaseDuration;

  return {
    firstPhaseDuration,
    secondPhaseDuration,
    thirdPhaseDuration,
    secondPhaseStartAt,
    thirdPhaseStartAt,
  };
};

export const calculateAdventurePointsEarnedBetween = (
  createdAt: number,
  serverSpeed: Server['configuration']['speed'],
  fromTimestamp: number,
  toTimestamp: number,
): number => {
  if (toTimestamp <= fromTimestamp) {
    return 0;
  }

  const {
    firstPhaseDuration,
    secondPhaseDuration,
    thirdPhaseDuration,
    secondPhaseStartAt,
    thirdPhaseStartAt,
  } = getAdventurePointIncreaseSchedule(createdAt, serverSpeed);

  return (
    countCompletedIntervalsInSegment(
      createdAt,
      secondPhaseStartAt,
      firstPhaseDuration,
      fromTimestamp,
      toTimestamp,
    ) +
    countCompletedIntervalsInSegment(
      secondPhaseStartAt,
      thirdPhaseStartAt,
      secondPhaseDuration,
      fromTimestamp,
      toTimestamp,
    ) +
    countCompletedIntervalsInSegment(
      thirdPhaseStartAt,
      Number.POSITIVE_INFINITY,
      thirdPhaseDuration,
      fromTimestamp,
      toTimestamp,
    )
  );
};

const getSegmentForTimestamp = (
  createdAt: number,
  timestamp: number,
  serverSpeed: Server['configuration']['speed'],
) => {
  const {
    firstPhaseDuration,
    secondPhaseDuration,
    thirdPhaseDuration,
    secondPhaseStartAt,
    thirdPhaseStartAt,
  } = getAdventurePointIncreaseSchedule(createdAt, serverSpeed);

  if (timestamp < secondPhaseStartAt) {
    return {
      segmentStartAt: createdAt,
      intervalDuration: firstPhaseDuration,
    };
  }

  if (timestamp < thirdPhaseStartAt) {
    return {
      segmentStartAt: secondPhaseStartAt,
      intervalDuration: secondPhaseDuration,
    };
  }

  return {
    segmentStartAt: thirdPhaseStartAt,
    intervalDuration: thirdPhaseDuration,
  };
};

export const calculateNextAdventurePointIncreaseAt = (
  createdAt: number,
  serverSpeed: Server['configuration']['speed'],
  timestamp: number,
): number => {
  const { intervalDuration, segmentStartAt } = getSegmentForTimestamp(
    createdAt,
    timestamp,
    serverSpeed,
  );

  return (
    segmentStartAt +
    (Math.floor((timestamp - segmentStartAt) / intervalDuration) + 1) *
      intervalDuration
  );
};
