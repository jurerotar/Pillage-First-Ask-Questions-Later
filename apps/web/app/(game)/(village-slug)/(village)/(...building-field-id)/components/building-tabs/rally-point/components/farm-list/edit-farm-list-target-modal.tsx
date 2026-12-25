import { useTranslation } from 'react-i18next';
import type { TroopAmounts } from '@pillage-first/types/models/troop';
import { FarmListTroopsForm } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/farm-list/farm-list-troops-form';
import { useFarmLists } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/hooks/use-farm-lists';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';

type EditFarmListTargetModalProps = {
  farmListId: number;
  tileId: number;
  title: string;
  troops: TroopAmounts;
  onClose: () => void;
};

export const EditFarmListTargetModal = ({
  farmListId,
  tileId,
  title,
  troops,
  onClose,
}: EditFarmListTargetModalProps) => {
  const { t } = useTranslation();
  const { updateFarmListTile, isUpdatingFarmListTile } = useFarmLists();

  return (
    <Dialog
      open
      onOpenChange={onClose}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <FarmListTroopsForm
          initialTroops={troops}
          submitLabel={t('Save')}
          isSubmitDisabled={isUpdatingFarmListTile}
          onSubmit={(updatedTroops) =>
            updateFarmListTile(
              { farmListId, tileId, troops: updatedTroops },
              { onSuccess: onClose },
            )
          }
        />
      </DialogContent>
    </Dialog>
  );
};
