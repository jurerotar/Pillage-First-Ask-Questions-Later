import {
  AttackRaidFormContent,
  type AttackRaidFormContentProps,
} from 'app/(game)/(village-slug)/components/send-troops/components/attack-raid-form-content';
import { Dialog, DialogContent } from 'app/components/ui/dialog';

type AttackRaidModalProps = Pick<
  AttackRaidFormContentProps,
  'action' | 'isActionSelectionEnabled'
> & {
  isOpen: boolean;
  onClose: () => void;
  targetTileId: NonNullable<AttackRaidFormContentProps['targetTileId']>;
};

export const AttackRaidModal = ({
  action,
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
          action={action}
          isActionSelectionEnabled={isActionSelectionEnabled}
          targetTileId={targetTileId}
          onSuccess={onClose}
          onClose={onClose}
        />
      </DialogContent>
    </Dialog>
  );
};
