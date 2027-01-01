import { useRef } from 'react';
import type { FieldValues } from 'react-hook-form';
import type { z } from 'zod';
import {
  type TroopMission,
  useVillageTroops,
} from 'app/(game)/(...village-slug)/hooks/troops/use-village-troops';
import { useDialog } from 'app/hooks/use-dialog';
import type { BaseTroopFormValues } from '../utils/schema';
import { type TroopFormOptions, useTroopForm } from './use-troop-form';

type UseTroopMovementFormOptions<T extends FieldValues & BaseTroopFormValues> =
  {
    schema: z.core.$ZodType<T>;
    formOptions: TroopFormOptions<T>;
    getMission: (data: T) => TroopMission;
    prepareConfirmation?: (data: T) => T;
    canConfirm?: (data: T) => boolean;
    onSuccess?: () => void;
  };

export const useTroopMovementForm = <
  T extends FieldValues & BaseTroopFormValues,
>({
  schema,
  formOptions,
  getMission,
  prepareConfirmation,
  canConfirm,
  onSuccess,
}: UseTroopMovementFormOptions<T>) => {
  const { sendTroops, isSendingTroops } = useVillageTroops();
  const { form, getBaseEventArgs, resetForm, validateTroopMovementAsync } =
    useTroopForm(schema, formOptions);

  const {
    isOpen: isConfirmationStepOpen,
    openModal: openConfirmationStep,
    closeModal: closeConfirmationStep,
    data: confirmation,
  } = useDialog<{ original: T; validatedType: TroopMission['type'] }>();

  const confirming = useRef(false);

  const dismissConfirmation = () => {
    if (confirmation && prepareConfirmation) {
      form.reset(confirmation.original, {
        keepDefaultValues: true,
        keepErrors: true,
      });
    }

    closeConfirmationStep();
  };

  const onFormSubmit = async (original: T) => {
    const prepared = prepareConfirmation?.(original) ?? original;
    const mission = getMission(prepared);

    if (!(await validateTroopMovementAsync(prepared, mission))) {
      return;
    }

    if (prepared !== original) {
      form.reset(prepared, { keepDefaultValues: true });
    }

    confirming.current = false;

    openConfirmationStep({ original, validatedType: mission.type });
  };

  const onConfirm = async () => {
    if (!confirmation || confirming.current) {
      return;
    }

    // Lock before form validation yields, until failure or a new confirmation.
    confirming.current = true;

    let dispatched = false;

    try {
      await form.handleSubmit(async (latestFormData) => {
        if (canConfirm && !canConfirm(latestFormData)) {
          return;
        }

        const mission = getMission(latestFormData);

        if (
          mission.type !== confirmation.validatedType &&
          !(await validateTroopMovementAsync(latestFormData, mission))
        ) {
          dismissConfirmation();
          return;
        }

        sendTroops(
          {
            ...mission,
            ...getBaseEventArgs(latestFormData),
          },
          {
            onError: () => {
              confirming.current = false;
            },
            onSuccess: () => {
              resetForm();
              closeConfirmationStep();
              onSuccess?.();
            },
          },
        );

        dispatched = true;
      }, dismissConfirmation)();
    } finally {
      if (!dispatched) {
        confirming.current = false;
      }
    }
  };

  return {
    form,
    formData: confirmation?.original ?? null,
    isConfirmationStepOpen,
    isConfirming: form.formState.isSubmitting || isSendingTroops,
    onConfirm,
    onFormSubmit,
    closeConfirmationStep: dismissConfirmation,
  };
};
