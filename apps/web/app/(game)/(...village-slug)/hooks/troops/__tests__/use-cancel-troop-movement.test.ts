// @vitest-environment happy-dom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type PropsWithChildren } from 'react';
import { expect, test, vi } from 'vitest';
import { useCancelTroopMovement } from '../use-cancel-troop-movement';

const remove = vi.hoisted(() => vi.fn());

vi.mock('app/(game)/providers/api/api-context', async () => {
  const { createContext } = await import('react');

  return { ApiContext: createContext({ apiClient: { delete: remove } }) };
});

test('cancels once per movement and releases the guard on failure', async () => {
  const client = new QueryClient();

  const { result, unmount } = renderHook(useCancelTroopMovement, {
    wrapper: ({ children }: PropsWithChildren) =>
      createElement(QueryClientProvider, { client }, children),
  });

  const cancelTwice = () =>
    act(() => {
      result.current.cancelTroopMovement(42);
      result.current.cancelTroopMovement(42);
    });

  remove.mockRejectedValueOnce(new Error('Failed to cancel'));
  cancelTwice();

  await waitFor(() =>
    expect(client.getMutationCache().getAll()[0].state.status).toBe('error'),
  );

  expect(remove).toHaveBeenCalledTimes(1);

  cancelTwice();

  await waitFor(() => expect(remove).toHaveBeenCalledTimes(2));
  expect(remove).toHaveBeenCalledWith('/troop-movements/:eventId', {
    path: { eventId: 42 },
  });

  unmount();
  client.clear();
});
