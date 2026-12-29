import { startTransition, use } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { getBuildingDataForLevel } from '@pillage-first/game-assets/utils/buildings';
import type { Building } from '@pillage-first/types/models/building';
import { assessBuildingRequirements } from '@pillage-first/utils/game/building-requirements';
import { BuildingCardContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/components/building-card/building-card';
import { BuildingFieldContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import { useBuildingActions } from 'app/(game)/(...village-slug)/(village)/hooks/use-building-actions';
import { ErrorBag } from 'app/(game)/(...village-slug)/components/error-bag';
import { useBuildingConstructionErrorBag } from 'app/(game)/(...village-slug)/hooks/construction/use-building-construction-error-bag';
import { usePreferences } from 'app/(game)/(...village-slug)/hooks/use-preferences';
import { useTribe } from 'app/(game)/(...village-slug)/hooks/use-tribe';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(...village-slug)/providers/current-village-building-queue-context';
import { Alert } from 'app/components/ui/alert';
import { Button } from 'app/components/ui/button';
import { ConfirmationDialog } from 'app/components/ui/confirmation-dialog';
import { useDialog } from 'app/hooks/use-dialog';

type BuildingCardActionsSectionProps = {
  buildingId: Building['id'];
  onBuildingConstruction: () => void;
};

const BuildingCardActionsConstruction = ({
  buildingId,
  onBuildingConstruction,
}: BuildingCardActionsSectionProps) => {
  const { t } = useTranslation();
  const { buildingFieldId } = use(BuildingFieldContext);
  const { getBuildingEventQueue } = use(CurrentVillageBuildingQueueContext);
  const { errorBag } = useBuildingConstructionErrorBag(
    buildingId,
    0,
    buildingFieldId,
  );
  const isScheduling = getBuildingEventQueue(buildingFieldId).length > 0;

  return (
    <>
      <Button
        data-testid="building-actions-construct-building-button"
        variant="default"
        size="fit"
        onClick={onBuildingConstruction}
        disabled={errorBag.length > 0}
      >
        {t(isScheduling ? 'Schedule' : 'Construct')}
      </Button>
      <ErrorBag errorBag={errorBag} />
    </>
  );
};

type BuildingCardActionsUpgradeProps = {
  onBuildingUpgrade: () => void;
  buildingLevel: number;
};

const BuildingCardActionsUpgrade = ({
  onBuildingUpgrade,
  buildingLevel,
}: BuildingCardActionsUpgradeProps) => {
  const { t } = useTranslation();
  const { buildingId } = use(BuildingCardContext);
  const { actualLevel, buildingFieldId } = use(BuildingFieldContext);
  const { getBuildingEventQueue } = use(CurrentVillageBuildingQueueContext);

  const { errorBag } = useBuildingConstructionErrorBag(
    buildingId,
    actualLevel,
    buildingFieldId,
  );
  const isScheduling = getBuildingEventQueue(buildingFieldId).length > 0;

  return (
    <>
      <Button
        data-testid="building-actions-upgrade-building-button"
        variant="default"
        size="fit"
        onClick={onBuildingUpgrade}
        disabled={errorBag.length > 0}
      >
        {isScheduling
          ? t('Schedule')
          : t('Upgrade to level {{level}}', { level: buildingLevel + 1 })}
      </Button>
      <ErrorBag errorBag={errorBag} />
    </>
  );
};

export const BuildingActions = () => {
  const { t } = useTranslation();
  const {
    buildingId,
    building,
    buildingConstructionReadinessAssessment,
    shouldAllowUnmetRequirementsForScheduledConstruction,
  } = use(BuildingCardContext);
  const navigate = useNavigate();
  const tribe = useTribe();
  const {
    buildingFieldId,
    virtualLevel,
    doesBuildingExist,
    maxLevelByBuildingId,
    buildingIdsInQueue,
  } = use(BuildingFieldContext);
  const { preferences } = usePreferences();
  const {
    isOpen: isScheduledConstructionConfirmationOpen,
    openModal: openScheduledConstructionConfirmationModal,
    closeModal: closeScheduledConstructionConfirmationModal,
  } = useDialog();
  const { constructBuilding, upgradeBuilding } = useBuildingActions(
    buildingId,
    buildingFieldId,
  );
  const { isMaxLevel } = getBuildingDataForLevel(buildingId, virtualLevel);

  const navigateBack = async () => {
    await navigate('..', { relative: 'path' });
  };

  const { canBuild } =
    buildingConstructionReadinessAssessment ??
    assessBuildingRequirements({
      building,
      tribe,
      maxLevelByBuildingId,
      buildingIdsInQueue,
    });
  const shouldConfirmUnmetScheduledConstruction =
    !canBuild && shouldAllowUnmetRequirementsForScheduledConstruction;

  const queueBuildingConstruction = async () => {
    await navigateBack();
    startTransition(() => {
      constructBuilding();
    });
  };

  const onBuildingConstruction = async () => {
    if (shouldConfirmUnmetScheduledConstruction) {
      openScheduledConstructionConfirmationModal();
      return;
    }

    await queueBuildingConstruction();
  };

  const onBuildingUpgrade = async () => {
    if (preferences.isAutomaticNavigationAfterBuildingLevelChangeEnabled) {
      await navigateBack();
    }

    startTransition(() => {
      upgradeBuilding();
    });
  };

  if (!doesBuildingExist) {
    if (!canBuild && !shouldAllowUnmetRequirementsForScheduledConstruction) {
      return null;
    }

    return (
      <section className="flex flex-col gap-2">
        <BuildingCardActionsConstruction
          buildingId={buildingId}
          onBuildingConstruction={onBuildingConstruction}
        />
        {shouldConfirmUnmetScheduledConstruction && (
          <ConfirmationDialog
            open={isScheduledConstructionConfirmationOpen}
            title={t('Confirm queued construction')}
            confirmVariant="confirm"
            confirmLabel={t('Confirm')}
            onClose={closeScheduledConstructionConfirmationModal}
            onConfirm={queueBuildingConstruction}
          >
            <Alert variant="warning">
              {t(
                'This building does not currently meet all requirements. You may still schedule it, but construction will only start if all prerequisites are met.',
              )}
            </Alert>
          </ConfirmationDialog>
        )}
      </section>
    );
  }

  if (isMaxLevel) {
    return null;
  }

  return (
    <section className="flex flex-col gap-2">
      <BuildingCardActionsUpgrade
        buildingLevel={virtualLevel}
        onBuildingUpgrade={onBuildingUpgrade}
      />
    </section>
  );
};
