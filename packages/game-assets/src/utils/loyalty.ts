import type { TileLoyaltyDto } from '@pillage-first/types/dtos/loyalty';
import type { Server } from '@pillage-first/types/models/server';

export const calculateOasisLoyaltyReduction = (defenderOases: number) => {
  switch (defenderOases) {
    case 1:
      return 40;
    case 2:
      return 60;
    default:
      // Unclaimed oases and villages holding three oases fall in one victory.
      return 100;
  }
};

export const calculateLoyaltyIncreaseInterval = (
  serverSpeed: Server['configuration']['speed'],
  isOasis = false,
): number => {
  return Math.trunc(((isOasis ? 30 : 60) * 60 * 1000) / serverSpeed);
};

export const getNextLoyaltyIncreaseAt = (
  serverCreatedAt: number,
  interval: number,
  timestamp: number,
): number => {
  const elapsedIntervals = Math.floor((timestamp - serverCreatedAt) / interval);
  return serverCreatedAt + (elapsedIntervals + 1) * interval;
};

export const getLoyaltyAt = (
  snapshot: TileLoyaltyDto,
  timestamp: number,
): TileLoyaltyDto => {
  const {
    loyalty,
    nextLoyaltyIncreaseAt,
    loyaltyIncreaseInterval,
    loyaltyIncreaseAmount,
  } = snapshot;

  if (nextLoyaltyIncreaseAt === null || timestamp < nextLoyaltyIncreaseAt) {
    return snapshot;
  }

  const ticks =
    1 +
    Math.floor((timestamp - nextLoyaltyIncreaseAt) / loyaltyIncreaseInterval);
  const currentLoyalty = Math.min(100, loyalty + ticks * loyaltyIncreaseAmount);

  return {
    ...snapshot,
    loyalty: currentLoyalty,
    nextLoyaltyIncreaseAt:
      currentLoyalty === 100
        ? null
        : nextLoyaltyIncreaseAt + ticks * loyaltyIncreaseInterval,
  };
};
