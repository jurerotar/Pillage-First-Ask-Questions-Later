import { useTranslation } from 'react-i18next';
import type { Tile } from '@pillage-first/types/models/tile';
import { useAttackRaidTroopForm } from '../hooks/use-attack-raid-troop-form';
import type { BattleType } from '../utils/attack-raid-form';
import { AttackRaidActionSelector } from './attack-raid-action-selector';
import { AttackRaidConfirmationOptions } from './attack-raid-confirmation-options';
import {
  TroopMovementConfirmationContent,
  TroopMovementConfirmationModal,
} from './confirmation-modal';
import { TroopSelectionForm } from './troop-selection-form';

export type AttackRaidFormContentProps = {
  type?: BattleType;
  isActionSelectionEnabled?: boolean;
  targetTileId?: Tile['id'];
  onClose?: () => void;
  onSuccess: () => void;
};

export const AttackRaidFormContent = ({
  type,
  isActionSelectionEnabled = true,
  targetTileId,
  onClose,
  onSuccess,
}: AttackRaidFormContentProps) => {
  const { t } = useTranslation();
  const {
    catapultTargetBuildingIds,
    closeConfirmationStep,
    confirmationOption,
    disabledUnitTiers,
    form,
    formData,
    isConfirmDisabled,
    isConfirmationStepOpen,
    onConfirm,
    onFormSubmit,
    tribe,
  } = useAttackRaidTroopForm({
    type,
    targetTileId,
    onSuccess,
  });

  const titles = {
    troopMovementAttack: t('Attack'),
    troopMovementRaid: t('Raid'),
    troopMovementScouting: t('Scouting'),
    troopMovementAnimalCapture: t('Capture animals'),
  };

  const confirmationTitle = titles[form.watch('type')];

  const confirmationProps = {
    onConfirm,
    tribe,
    title: confirmationTitle,
    backLabel: t('Back'),
    isConfirmDisabled,
    unitTableDetails: confirmationOption && (
      <AttackRaidConfirmationOptions
        confirmationOption={confirmationOption}
        catapultTargetBuildingIds={catapultTargetBuildingIds}
        form={form}
      />
    ),
  };

  if (onClose && isConfirmationStepOpen && formData) {
    return (
      <TroopMovementConfirmationContent
        {...confirmationProps}
        onBack={closeConfirmationStep}
        formData={formData}
      />
    );
  }

  return (
    <>
      <TroopSelectionForm
        form={form}
        onSubmit={onFormSubmit}
        title={onClose ? t('Send troops') : undefined}
        units={{ disabledUnitTiers }}
        target={{
          selector: 'coordinates',
          isDisabled: targetTileId !== undefined,
          extraContent: (
            <AttackRaidActionSelector isDisabled={!isActionSelectionEnabled} />
          ),
        }}
        footer={{ onCancel: onClose }}
      />
      {!onClose && formData && (
        <TroopMovementConfirmationModal
          {...confirmationProps}
          isOpen={isConfirmationStepOpen}
          onClose={closeConfirmationStep}
          formData={formData}
        />
      )}
    </>
  );
};
