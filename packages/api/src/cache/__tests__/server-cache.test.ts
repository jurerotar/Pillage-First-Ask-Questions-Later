import { expect, test, vi } from 'vitest';
import {
  prepareTestDatabase,
  setTestServerConfiguration,
} from '@pillage-first/api/testing';
import { getServer } from '../server-cache';

test('reads the server once across transactions and freezes nested configuration', async () => {
  using database = await prepareTestDatabase();
  using read = vi.spyOn(database, 'selectObject');

  const server = getServer(database);

  database.transaction((tx) => {
    expect(getServer(tx)).toBe(server);
  });

  expect(read).toHaveBeenCalledTimes(1);
  expect(Object.isFrozen(server)).toBe(true);
  expect(Object.isFrozen(server.configuration)).toBe(true);
  expect(Object.isFrozen(server.playerConfiguration)).toBe(true);
});

test('reloading one world after a configuration change leaves other worlds cached', async () => {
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
  expect(getServer(first)).toBe(updated);
  expect(getServer(second)).toBe(other);
});
