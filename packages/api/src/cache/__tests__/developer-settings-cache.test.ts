import { expect, test, vi } from 'vitest';
import { prepareTestDatabase } from '@pillage-first/api/testing';
import { getMovementDuration } from '../../utils/troop-movements';
import {
  getDeveloperSettings,
  setDeveloperSetting,
} from '../developer-settings-cache';

test('duration checks share one settings read across transactions until a setting changes', async () => {
  using database = await prepareTestDatabase();
  using read = vi.spyOn(database, 'selectObject');
  const duration = vi.fn(() => 500);

  expect(getMovementDuration(database, duration)).toBe(500);

  database.transaction((tx) => {
    expect(getMovementDuration(tx, duration)).toBe(500);
  });

  expect(read).toHaveBeenCalledTimes(1);

  setDeveloperSetting(database, 'isInstantUnitTravelEnabled', true);

  expect(getMovementDuration(database, duration)).toBe(0);
  expect(getMovementDuration(database, duration)).toBe(0);
  expect(read).toHaveBeenCalledTimes(2);
  expect(duration).toHaveBeenCalledTimes(2);

  setDeveloperSetting(database, 'isInstantUnitTravelEnabled', false);

  expect(getMovementDuration(database, duration)).toBe(500);
  expect(read).toHaveBeenCalledTimes(3);
  expect(duration).toHaveBeenCalledTimes(3);
});

test('updating one world leaves other worlds cached', async () => {
  using first = await prepareTestDatabase();
  using second = await prepareTestDatabase();

  const original = getDeveloperSettings(second);

  setDeveloperSetting(first, 'isFreeUnitTrainingEnabled', true);

  expect(getDeveloperSettings(first).isFreeUnitTrainingEnabled).toBe(true);
  expect(getDeveloperSettings(second)).toBe(original);
  expect(original.isFreeUnitTrainingEnabled).toBe(false);
});
