import { expect, test } from 'vitest';
import {
  prepareTestDatabase,
  setTestServerConfiguration,
} from '@pillage-first/api/testing';
import { getServer } from '../server-cache';

test('changing one game world leaves other worlds unchanged', async () => {
  using first = await prepareTestDatabase();
  using second = await prepareTestDatabase();

  const original = getServer(first);
  const other = getServer(second);

  setTestServerConfiguration(first, {
    speed: 5,
    seed: 'updated',
    createdAt: 0,
  });

  const updated = getServer(first);

  expect(updated).toMatchObject({
    seed: 'updated',
    createdAt: 0,
    configuration: { ...original.configuration, speed: 5 },
  });

  expect(getServer(second)).toStrictEqual(other);
});
