import {
  AttackRaidFormContent,
  type AttackRaidFormContentProps,
} from 'app/(game)/(village-slug)/components/send-troops/components/attack-raid-form-content';
import { Dialog, DialogContent } from 'app/components/ui/dialog';
import type { ModalProps } from 'app/hooks/use-dialog';

type AttackRaidModalProps = Pick<
  AttackRaidFormContentProps,
  'type' | 'isActionSelectionEnabled'
> &
  ModalProps & {
    targetTileId: NonNullable<AttackRaidFormContentProps['targetTileId']>;
  };

export const AttackRaidModal = ({
  type,
  isActionSelectionEnabled,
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
        <AttackRaidFormContent
          type={type}
          isActionSelectionEnabled={isActionSelectionEnabled}
          targetTileId={targetTileId}
          onSuccess={onClose}
          onClose={onClose}
        />
      </DialogContent>
    </Dialog>
  );
};
