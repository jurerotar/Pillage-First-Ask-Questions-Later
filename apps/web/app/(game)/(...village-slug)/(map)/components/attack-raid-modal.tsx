import type { ReactNode } from 'react';
import { Suspense } from 'react';
import {
  AttackRaidFormContent,
  type AttackRaidFormContentProps,
} from 'app/(game)/(...village-slug)/features/send-troops/components/attack-raid-form-content';
import { Dialog, DialogContent } from 'app/components/ui/dialog';
import { SendTroopsModalSkeleton } from './send-troops-modal-skeleton';

type AttackRaidModalProps = Pick<
  AttackRaidFormContentProps,
  'allowedBattleTypes'
> & {
  header: ReactNode;
  isOpen: boolean;
  onClose: () => void;
  targetTileId: NonNullable<AttackRaidFormContentProps['targetTileId']>;
};

export const AttackRaidModal = ({
  header,
  allowedBattleTypes,
  isOpen,
  onClose,
  targetTileId,
}: AttackRaidModalProps) => {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent>
        <Suspense fallback={<SendTroopsModalSkeleton header={header} />}>
          <AttackRaidFormContent
            header={header}
            allowedBattleTypes={allowedBattleTypes}
            targetTileId={targetTileId}
            onSuccess={onClose}
            onClose={onClose}
          />
        </Suspense>
      </DialogContent>
    </Dialog>
  );
};
