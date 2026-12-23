import { describe, expect, test } from 'vitest';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import { meetsBuildingRequirements } from '../village-buildings';

describe('meetsBuildingRequirements', () => {
  const fields: BuildingField[] = [
    { id: 19, buildingId: 'MAIN_BUILDING', level: 10 },
    { id: 20, buildingId: 'WAREHOUSE', level: 2 },
    { id: 21, buildingId: 'WAREHOUSE', level: 5 },
    { id: 39, buildingId: 'RALLY_POINT', level: 0 },
  ];

  test('accepts multiple requirements when each minimum level is met', () => {
    expect(
      meetsBuildingRequirements(fields, [
        ['MAIN_BUILDING', 10],
        ['WAREHOUSE', 2],
      ]),
    ).toBe(true);
  });

  test('rejects a level zero Rally Point even when the other requirement is met', () => {
    expect(
      meetsBuildingRequirements(fields, [
        ['MAIN_BUILDING', 10],
        ['RALLY_POINT', 1],
      ]),
    ).toBe(false);
  });

  test('rejects a missing building', () => {
    expect(meetsBuildingRequirements(fields, [['SMITHY', 1]])).toBe(false);
  });

  test('accepts any matching building at the required level', () => {
    expect(meetsBuildingRequirements(fields, [['WAREHOUSE', 5]])).toBe(true);
  });
});
