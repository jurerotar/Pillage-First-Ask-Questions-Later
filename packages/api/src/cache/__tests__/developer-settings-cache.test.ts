import { expect, test } from 'vitest';
import { prepareTestDatabase } from '@pillage-first/api/testing';
import { getMovementDuration } from '../../utils/troop-movements';
import {
  getDeveloperSettings,
  setDeveloperSetting,
} from '../developer-settings-cache';

test('enabling and disabling instant travel changes troop movement duration', async () => {
  using database = await prepareTestDatabase();
  const duration = () => 500;

  expect(getMovementDuration(database, duration)).toBe(500);

  setDeveloperSetting(database, 'isInstantUnitTravelEnabled', true);

  expect(getMovementDuration(database, duration)).toBe(0);

  setDeveloperSetting(database, 'isInstantUnitTravelEnabled', false);

  expect(getMovementDuration(database, duration)).toBe(500);
});

test('free unit training applies only to the selected game world', async () => {
  using first = await prepareTestDatabase();
  using second = await prepareTestDatabase();

  setDeveloperSetting(first, 'isFreeUnitTrainingEnabled', true);

  expect(getDeveloperSettings(first).isFreeUnitTrainingEnabled).toBe(true);
  expect(getDeveloperSettings(second).isFreeUnitTrainingEnabled).toBe(false);
});
