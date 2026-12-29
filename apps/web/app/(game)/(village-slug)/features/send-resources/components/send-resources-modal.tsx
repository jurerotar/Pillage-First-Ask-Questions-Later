import type { ReactNode } from 'react';
import { Suspense } from 'react';
import { Dialog, DialogContent } from 'app/components/ui/dialog';
import { useSendResourcesForm } from '../hooks/use-send-resources-form';
import type { VillageOption } from '../utils/villages';
import {
  SendResourcesConfirmationStep,
  SendResourcesFormContent,
} from './send-resources-form';
import { SendResourcesModalSkeleton } from './send-resources-modal-skeleton';

type SendResourcesModalProps = {
  initialTargetVillage?: VillageOption;
  isOpen: boolean;
  isTargetVillageSelectorDisabled?: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  header?: ReactNode;
};

type SendResourcesModalContentProps = Omit<SendResourcesModalProps, 'isOpen'>;

const SendResourcesModalContent = ({
  initialTargetVillage,
  isTargetVillageSelectorDisabled = false,
  onClose,
  onSuccess,
  header,
}: SendResourcesModalContentProps) => {
  const formState = useSendResourcesForm({
    initialTargetVillage,
    onSuccess: () => {
      onSuccess?.();
      onClose();
    },
  });

  return formState.isConfirmationOpen ? (
    <SendResourcesConfirmationStep
      formState={formState}
      onConfirm={onClose}
    />
  ) : (
    <SendResourcesFormContent
      formState={formState}
      header={header}
      isTargetVillageSelectorDisabled={isTargetVillageSelectorDisabled}
      onCancel={onClose}
    />
  );
};

export const SendResourcesModal = ({
  isOpen,
  ...props
}: SendResourcesModalProps) => {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && props.onClose()}
    >
      <DialogContent>
        <Suspense
          fallback={<SendResourcesModalSkeleton header={props.header} />}
        >
          <SendResourcesModalContent {...props} />
        </Suspense>
      </DialogContent>
    </Dialog>
  );
};
