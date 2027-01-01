import { describe, expect, test } from 'vitest';
import { getScheduledBuildingConstructionResourceChecks } from 'app/(game)/(...village-slug)/hooks/construction/use-building-construction-error-bag';

describe(getScheduledBuildingConstructionResourceChecks, () => {
  test('only ignores currently missing resources when scheduling', () => {
    expect(
      getScheduledBuildingConstructionResourceChecks({
        hasEnoughGranaryCapacity: false,
        hasEnoughResources: false,
        hasEnoughWarehouseCapacity: false,
        isScheduling: true,
      }),
    ).toStrictEqual({
      hasEnoughGranaryCapacity: false,
      hasEnoughResources: true,
      hasEnoughWarehouseCapacity: false,
    });
  });

  test('keeps resource checks unchanged outside scheduling', () => {
    expect(
      getScheduledBuildingConstructionResourceChecks({
        hasEnoughGranaryCapacity: true,
        hasEnoughResources: false,
        hasEnoughWarehouseCapacity: true,
        isScheduling: false,
      }),
    ).toStrictEqual({
      hasEnoughGranaryCapacity: true,
      hasEnoughResources: false,
      hasEnoughWarehouseCapacity: true,
    });
  });
});
