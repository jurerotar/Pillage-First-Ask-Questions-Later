// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { expect, test, vi } from 'vitest';
import {
  type BaseTroopFormValues,
  baseTroopFormSchema,
} from '../../utils/schema';
import { useTroopMovementForm } from '../use-troop-movement-form';

const { sendTroops, validate } = vi.hoisted(() => ({
  sendTroops: vi.fn(),
  validate: vi.fn(async () => true),
}));

vi.mock('app/(game)/(...village-slug)/hooks/troops/use-village-troops', () => ({
  useVillageTroops: () => ({ sendTroops, isSendingTroops: false }),
}));

vi.mock('../use-troop-form', () => ({
  useTroopForm: () => ({
    form: useForm({
      resolver: async (values) => {
        await validate();

        return { values, errors: {} };
      },
    }),
    validateTroopMovementAsync: async () => true,
    getBaseEventArgs: () => ({ targetTileId: 2, troops: { HERO: 1 } }),
    resetForm: vi.fn(),
  }),
}));

test('guards validation and dispatch, allows retry and a fresh identical order', async () => {
  const { result } = renderHook(() =>
    useTroopMovementForm<BaseTroopFormValues>({
      schema: baseTroopFormSchema,
      formOptions: { defaultValues: {} },
      getMission: () => ({ type: 'troopMovementRaid' }),
    }),
  );

  const open = () =>
    act(async () => {
      await result.current.onFormSubmit({ units: [], target: { tileId: 2 } });
    });

  const doubleConfirm = () =>
    act(async () => {
      await Promise.all([
        result.current.onConfirm(),
        result.current.onConfirm(),
      ]);
    });

  await open();
  await doubleConfirm();

  expect(validate).toHaveBeenCalledTimes(1);
  expect(sendTroops).toHaveBeenCalledTimes(1);

  sendTroops.mock.calls[0][1].onError();
  await doubleConfirm();

  expect(sendTroops).toHaveBeenCalledTimes(2);

  act(() => {
    sendTroops.mock.calls[1][1].onSuccess();
  });

  await open();
  await doubleConfirm();

  expect(sendTroops).toHaveBeenCalledTimes(3);
});
