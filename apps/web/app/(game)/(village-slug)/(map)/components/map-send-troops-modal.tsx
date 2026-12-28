import { useTranslation } from 'react-i18next';
import type { Tile } from '@pillage-first/types/models/tile';
import { AttackRaidModal } from 'app/(game)/(village-slug)/(map)/components/attack-raid-modal';
import { TroopMovementConfirmationContent } from 'app/(game)/(village-slug)/components/send-troops/components/confirmation-modal';
import { ReinforcementRelocationActionSelector } from 'app/(game)/(village-slug)/components/send-troops/components/reinforcement-relocation-action-selector';
import { SendTroopsModalContent } from 'app/(game)/(village-slug)/components/send-troops/components/send-troops-modal';
import { useFoundNewVillageTroopForm } from 'app/(game)/(village-slug)/components/send-troops/hooks/use-found-new-village-troop-form';
import { useReinforcementRelocationTroopForm } from 'app/(game)/(village-slug)/components/send-troops/hooks/use-reinforcement-relocation-troop-form';
import type { BattleType } from 'app/(game)/(village-slug)/components/send-troops/utils/attack-raid-form';
import { Dialog, DialogContent } from 'app/components/ui/dialog';

export type MapSendTroopsAction = {
  mode: 'attack-or-raid' | 'found-new-village' | 'reinforcement';
  type?: BattleType;
  isOffensiveActionSelectionEnabled?: boolean;
  isRelocationEnabled?: boolean;
  targetTileId: Tile['id'];
};

type MapSendTroopsModalProps = {
  action: MapSendTroopsAction | null;
  isOpen: boolean;
  onClose: () => void;
};

type FoundNewVillageModalProps = {
  isOpen: boolean;
  onClose: () => void;
  targetTileId: Tile['id'];
};

const FoundNewVillageModal = ({
  isOpen,
  onClose,
  targetTileId,
}: FoundNewVillageModalProps) => {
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

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent>
        {isConfirmationStepOpen && formData ? (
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
            title={t('Found a new village')}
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
        )}
      </DialogContent>
    </Dialog>
  );
};

type ReinforcementRelocationModalProps = {
  isOpen: boolean;
  isRelocationEnabled?: boolean;
  onClose: () => void;
  targetTileId: Tile['id'];
};

const ReinforcementRelocationModal = ({
  isOpen,
  isRelocationEnabled = true,
  onClose,
  targetTileId,
}: ReinforcementRelocationModalProps) => {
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
    action: 'reinforcement',
    targetTileId,
    onSuccess: onClose,
  });

  const confirmationTitle =
    formData?.action === 'reinforcement' ? t('Reinforcement') : t('Relocation');

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent>
        {isConfirmationStepOpen && formData ? (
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
            title={
              isRelocationEnabled
                ? t('Reinforce or relocate')
                : t('Reinforcement')
            }
            form={form}
            target={{
              selector: 'playerVillage',
              isDisabled: true,
              extraContent: (
                <ReinforcementRelocationActionSelector
                  isRelocationEnabled={isRelocationEnabled}
                />
              ),
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};

export const MapSendTroopsModal = ({
  action,
  isOpen,
  onClose,
}: MapSendTroopsModalProps) => {
  if (!action) {
    return null;
  }

  const key = `${action.mode}-${action.targetTileId}-${action.type ?? 'troopMovementAttack'}-${action.isOffensiveActionSelectionEnabled ?? true}-${action.isRelocationEnabled ?? true}`;

  if (action.mode === 'found-new-village') {
    return (
      <FoundNewVillageModal
        key={key}
        isOpen={isOpen}
        onClose={onClose}
        targetTileId={action.targetTileId}
      />
    );
  }

  if (action.mode === 'attack-or-raid') {
    return (
      <AttackRaidModal
        key={key}
        type={action.type}
        isActionSelectionEnabled={action.isOffensiveActionSelectionEnabled}
        isOpen={isOpen}
        onClose={onClose}
        targetTileId={action.targetTileId}
      />
    );
  }

  return (
    <ReinforcementRelocationModal
      key={key}
      isOpen={isOpen}
      isRelocationEnabled={action.isRelocationEnabled}
      onClose={onClose}
      targetTileId={action.targetTileId}
    />
  );
};
