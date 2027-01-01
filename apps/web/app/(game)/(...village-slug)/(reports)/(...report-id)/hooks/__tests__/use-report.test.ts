import { QueryClient } from '@tanstack/react-query';
import { expect, test } from 'vitest';
import {
  reportListingsCacheKey,
  unreadReportCountQueryKey,
} from 'app/(game)/constants/query-keys';
import { markReportRead } from '../use-report';

const globalKey = [reportListingsCacheKey, 1, 'global'];
const tileKey = [reportListingsCacheKey, 'tile', 9];
const countKey = [reportListingsCacheKey, unreadReportCountQueryKey];

test.each([
  { name: 'read', isRead: true, refresh: false },
  { name: 'unread', isRead: false, refresh: true },
  { name: 'missing', isRead: undefined, refresh: true },
])('opening a $name report', ({ isRead, refresh }) => {
  const client = new QueryClient();
  client.setQueryData(countKey, 2);
  client.setQueryData(globalKey, [
    { id: isRead === undefined ? 2 : 1, isRead: isRead ?? false },
  ]);

  markReportRead(client, 1);

  expect(client.getQueryState(countKey)?.isInvalidated).toBe(refresh);
  expect(client.getQueryState(globalKey)?.dataUpdateCount).toBe(
    isRead === false ? 2 : 1,
  );
});

test('an unread listing overrides a read copy without rewriting the read listing', () => {
  const client = new QueryClient();
  client.setQueryData(countKey, 2);
  client.setQueryData(globalKey, [{ id: 1, isRead: true }]);
  client.setQueryData(tileKey, [{ id: 1, isRead: false }]);

  markReportRead(client, 1);

  expect(client.getQueryState(countKey)?.isInvalidated).toBe(true);
  expect(client.getQueryState(globalKey)?.dataUpdateCount).toBe(1);
  expect(client.getQueryData(tileKey)).toEqual([{ id: 1, isRead: true }]);
});

test('an invalidated read listing cannot confirm the current read state', async () => {
  const client = new QueryClient();
  client.setQueryData(countKey, 2);
  client.setQueryData(globalKey, [{ id: 1, isRead: true }]);
  await client.invalidateQueries({ queryKey: globalKey });

  markReportRead(client, 1);

  expect(client.getQueryState(countKey)?.isInvalidated).toBe(true);
  expect(client.getQueryState(globalKey)?.isInvalidated).toBe(true);
});
