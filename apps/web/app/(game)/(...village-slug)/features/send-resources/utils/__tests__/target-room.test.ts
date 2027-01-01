import { describe, expect, test } from 'vitest';
import { getTotalResources } from '../resources';
import { getFillAllocation, getOverflow, getTargetRoom } from '../target-room';

const HOUR = 3_600_000;
const none = { wood: 0, clay: 0, iron: 0, wheat: 0 };
const all = (amount: number) => ({
  wood: amount,
  clay: amount,
  iron: amount,
  wheat: amount,
});

const base = {
  arrivesAt: 2 * HOUR,
  capacity: { ...all(1000), wheat: 800 },
  deliveries: [],
  hourlyProduction: none,
  effectiveUpdates: all(0),
  storedAmounts: all(200),
};

describe(getTargetRoom, () => {
  test('counts production until arrival and uses each storage cap', () => {
    const { room } = getTargetRoom({
      ...base,
      hourlyProduction: { wood: 100, clay: 0, iron: 1000, wheat: -50 },
    });

    expect(room).toStrictEqual({ wood: 600, clay: 800, iron: 0, wheat: 700 });
  });

  test('counts deliveries that land first, capped by storage', () => {
    const { room, reserved } = getTargetRoom({
      ...base,
      hourlyProduction: { ...none, wheat: -100 },
      deliveries: [
        { arrivesAt: HOUR, resources: { ...none, clay: 300, wheat: 5000 } },
      ],
    });

    expect(room).toStrictEqual({ wood: 800, clay: 500, iron: 800, wheat: 100 });
    expect(reserved).toStrictEqual(none);
  });

  test('sets space aside for deliveries that land later', () => {
    const { room, reserved } = getTargetRoom({
      ...base,
      deliveries: [
        { arrivesAt: 3 * HOUR, resources: { ...none, wood: 300, clay: 900 } },
      ],
    });

    expect(room).toStrictEqual({ wood: 500, clay: 0, iron: 800, wheat: 600 });
    expect(reserved).toStrictEqual({ ...none, wood: 300, clay: 900 });
  });

  test('leaves two minutes of production spare when filling', () => {
    const { room, fillRoom } = getTargetRoom({
      ...base,
      hourlyProduction: { ...none, wood: 300, wheat: -300 },
      effectiveUpdates: all(2 * HOUR),
      storedAmounts: all(200),
    });

    expect(room).toStrictEqual({ wood: 800, clay: 800, iron: 800, wheat: 600 });
    expect(fillRoom).toStrictEqual({ ...room, wood: 790 });
  });

  test('ignores deliveries already included in the stock', () => {
    const { room } = getTargetRoom({
      ...base,
      effectiveUpdates: all(HOUR),
      storedAmounts: all(200),
      deliveries: [{ arrivesAt: HOUR, resources: all(300) }],
    });

    expect(room.wood).toBe(800);
  });
});

describe(getOverflow, () => {
  test('returns only the part that does not fit', () => {
    expect(
      getOverflow({ ...none, wood: 500, clay: 100 }, all(300)),
    ).toStrictEqual({ ...none, wood: 200 });
  });
});

describe(getFillAllocation, () => {
  const targetRoom = {
    capacity: all(1000),
    fillRoom: { wood: 900, clay: 500, iron: 100, wheat: 0 },
  };

  test('is limited by stock and room when merchants can carry it all', () => {
    expect(
      getFillAllocation({
        availableResources: { ...all(5000), clay: 50 },
        targetRoom,
        totalCapacity: 5000,
      }),
    ).toStrictEqual({ wood: 900, clay: 50, iron: 100, wheat: 0 });
  });

  test('tops up the lowest resource first when merchants are short', () => {
    expect(
      getFillAllocation({
        availableResources: all(5000),
        targetRoom,
        totalCapacity: 300,
      }),
    ).toStrictEqual({ ...none, wood: 300 });

    expect(
      getFillAllocation({
        availableResources: all(5000),
        targetRoom,
        totalCapacity: 600,
      }),
    ).toStrictEqual({ ...none, wood: 500, clay: 100 });
  });

  test('uses every unit of merchant capacity despite rounding', () => {
    const allocation = getFillAllocation({
      availableResources: all(5000),
      targetRoom: { capacity: all(1000), fillRoom: all(1000) },
      totalCapacity: 1001,
    });

    expect(getTotalResources(allocation)).toBe(1001);
  });

  test('sends nothing without merchants', () => {
    expect(
      getFillAllocation({
        availableResources: all(5000),
        targetRoom,
        totalCapacity: 0,
      }),
    ).toStrictEqual(none);
  });
});
