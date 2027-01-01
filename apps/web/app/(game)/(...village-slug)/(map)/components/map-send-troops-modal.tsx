import { type ReactNode, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  OasisTile,
  OccupiableTile,
  Tile,
} from '@pillage-first/types/models/tile';
import { AttackRaidModal } from 'app/(game)/(...village-slug)/(map)/components/attack-raid-modal';
import { TroopMovementConfirmationContent } from 'app/(game)/(...village-slug)/features/send-troops/components/confirmation-modal';
import { ReinforcementRelocationActionSelector } from 'app/(game)/(...village-slug)/features/send-troops/components/reinforcement-relocation-action-selector';
import { SendTroopsModalContent } from 'app/(game)/(...village-slug)/features/send-troops/components/send-troops-modal';
import { useFoundNewVillageTroopForm } from 'app/(game)/(...village-slug)/features/send-troops/hooks/use-found-new-village-troop-form';
import { useReinforcementRelocationTroopForm } from 'app/(game)/(...village-slug)/features/send-troops/hooks/use-reinforcement-relocation-troop-form';
import type { AllowedBattleTypes } from 'app/(game)/(...village-slug)/features/send-troops/utils/attack-raid-form';
import type { AllowedReinforcementActions } from 'app/(game)/(...village-slug)/features/send-troops/utils/schema';
import { Dialog, DialogContent } from 'app/components/ui/dialog';
import { SendTroopsModalSkeleton } from './send-troops-modal-skeleton';
import { TileDialogHeader } from './tile-dialog-header';

type ReinforcementTarget = {
  allowedActions: AllowedReinforcementActions;
  targetSelector: 'coordinates' | 'playerVillage';
};

export type MapSendTroopsAction = { tile: OasisTile | OccupiableTile } & (
  | { mode: 'attack-or-raid'; allowedBattleTypes: AllowedBattleTypes }
  | { mode: 'found-new-village' }
  | ({ mode: 'reinforcement' } & ReinforcementTarget)
);

type MapSendTroopsModalProps = {
  action: MapSendTroopsAction | null;
  isOpen: boolean;
  onClose: () => void;
};

type FoundNewVillageModalContentProps = {
  header: ReactNode;
  onClose: () => void;
  targetTileId: Tile['id'];
};

const FoundNewVillageModalContent = ({
  header,
  onClose,
  targetTileId,
}: FoundNewVillageModalContentProps) => {
  const { t } = useTranslation();
  const {
    closeConfirmationStep,
    disabledUnitTiers,
    form,
    formData,
    isConfirmationStepOpen,
    maxUnits,
    onConfirm,
    onFormSubmit,
    tribe,
  } = useFoundNewVillageTroopForm({ targetTileId, onSuccess: onClose });

  return isConfirmationStepOpen && formData ? (
    <TroopMovementConfirmationContent
      onBack={closeConfirmationStep}
      onConfirm={onConfirm}
      formData={formData}
      title={t('Found a new village')}
      tribe={tribe}
      backLabel={t('Back')}
    />
  ) : (
    <SendTroopsModalContent
      onClose={onClose}
      onSubmit={onFormSubmit}
      header={header}
      form={form}
      units={{
        disabledUnitTiers,
        maxUnits,
      }}
      target={{
        selector: 'coordinates',
        isDisabled: true,
      }}
    />
  );
};

type ReinforcementRelocationModalContentProps = {
  header: ReactNode;
  onClose: () => void;
  targetTileId: Tile['id'];
} & ReinforcementTarget;

const ReinforcementRelocationModalContent = ({
  allowedActions,
  targetSelector,
  header,
  onClose,
  targetTileId,
}: ReinforcementRelocationModalContentProps) => {
  const { t } = useTranslation();
  const {
    closeConfirmationStep,
    form,
    formData,
    isConfirmationStepOpen,
    onConfirm,
    onFormSubmit,
    tribe,
  } = useReinforcementRelocationTroopForm({
    action: allowedActions[0],
    targetTileId,
    onSuccess: onClose,
  });

  const confirmationTitle =
    formData?.action === 'reinforcement' ? t('Reinforcement') : t('Relocation');

  return isConfirmationStepOpen && formData ? (
    <TroopMovementConfirmationContent
      onBack={closeConfirmationStep}
      onConfirm={onConfirm}
      formData={formData}
      title={confirmationTitle}
      tribe={tribe}
      backLabel={t('Back')}
    />
  ) : (
    <SendTroopsModalContent
      onClose={onClose}
      onSubmit={onFormSubmit}
      header={header}
      form={form}
      target={{
        selector: targetSelector,
        isDisabled: true,
        extraContent: (
          <ReinforcementRelocationActionSelector
            allowedActions={allowedActions}
          />
        ),
      }}
    />
  );
};

export const MapSendTroopsModal = ({
  action,
  isOpen,
  onClose,
}: MapSendTroopsModalProps) => {
  const { t } = useTranslation();

  if (!action) {
    return null;
  }

  const key = `${action.mode}-${action.tile.id}`;

  const header = (
    <TileDialogHeader
      tile={action.tile}
      actionTitle={
        action.mode === 'found-new-village'
          ? t('Found a new village')
          : t('Send troops')
      }
    />
  );

  if (action.mode === 'attack-or-raid') {
    return (
      <AttackRaidModal
        header={header}
        key={`${key}-${action.allowedBattleTypes.join('-')}`}
        allowedBattleTypes={action.allowedBattleTypes}
        isOpen={isOpen}
        onClose={onClose}
        targetTileId={action.tile.id}
      />
    );
  }

  return (
    <Dialog
      key={key}
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent>
        <Suspense fallback={<SendTroopsModalSkeleton header={header} />}>
          {action.mode === 'found-new-village' ? (
            <FoundNewVillageModalContent
              header={header}
              onClose={onClose}
              targetTileId={action.tile.id}
            />
          ) : (
            <ReinforcementRelocationModalContent
              key={action.allowedActions.join('-')}
              header={header}
              allowedActions={action.allowedActions}
              targetSelector={action.targetSelector}
              onClose={onClose}
              targetTileId={action.tile.id}
            />
          )}
        </Suspense>
      </DialogContent>
    </Dialog>
  );
};
