import { useMutation } from '@tanstack/react-query';
import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { Village } from '@pillage-first/types/models/village';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useGameNavigation } from 'app/(game)/(...village-slug)/hooks/routes/use-game-navigation';
import {
  bookmarksCacheKey,
  collectableQuestCountCacheKey,
  culturePointsCacheKey,
  currentVillageCacheKey,
  effectsCacheKey,
  eventsCacheKey,
  farmListsCacheKey,
  gatherersHutExpeditionsCacheKey,
  heroCacheKey,
  occupiableOasisInRangeCacheKey,
  playerRankingsCacheKey,
  playerVillagesCacheKey,
  questsCacheKey,
  reportListingsCacheKey,
  reportsCacheKey,
  scheduledBuildingUpgradesCacheKey,
  sentReinforcementsCacheKey,
  tilesCacheKey,
  tileTroopsCacheKey,
  tradeRoutesCacheKey,
  trapperCagesCacheKey,
  troopMovementsCacheKey,
  unitResearchCacheKey,
  unreadReportCountQueryKey,
  villageCelebrationCacheKey,
  villageListingCacheKey,
  villageRankingsCacheKey,
  villageTroopsCacheKey,
  villageUnitCountCacheKey,
  woundedTroopsCacheKey,
} from 'app/(game)/constants/query-keys';
import { usePlayerVillageListing } from 'app/(game)/hooks/use-player-village-listing';
import { ApiContext } from 'app/(game)/providers/api/api-context';
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';
import { Button } from 'app/components/ui/button';
import { ConfirmationDialog } from 'app/components/ui/confirmation-dialog';
import { useDialog } from 'app/hooks/use-dialog';
import { invalidateQueries } from 'app/utils/react-query';

type AbandonVillageConfirmationProps = {
  title: string;
  villageId: Village['id'];
  nextVillageSlug: Village['slug'];
};

const AbandonVillageConfirmation = ({
  title,
  villageId,
  nextVillageSlug,
}: AbandonVillageConfirmationProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { getVillageBasePath } = useGameNavigation();
  const { apiClient } = use(ApiContext);
  const { isOpen, openModal, closeModal } = useDialog();

  const {
    mutate: abandonVillage,
    isPending,
    isError,
  } = useMutation({
    mutationFn: async () => {
      await apiClient.delete('/villages/:villageId', { path: { villageId } });
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await navigate(`${getVillageBasePath(nextVillageSlug)}/village`, {
        replace: true,
      });

      await invalidateQueries(context, [
        [currentVillageCacheKey],
        [villageListingCacheKey],
        [playerVillagesCacheKey],
        [playerRankingsCacheKey],
        [reportListingsCacheKey],
        [reportsCacheKey],
        [unreadReportCountQueryKey],
        [bookmarksCacheKey, villageId],
        [farmListsCacheKey],
        [eventsCacheKey, 'buildingConstruction', villageId],
        [eventsCacheKey, 'buildingLevelChange', villageId],
        [eventsCacheKey, 'buildingDestruction', villageId],
        [scheduledBuildingUpgradesCacheKey, villageId],
        [unitResearchCacheKey, villageId],
        [eventsCacheKey, 'unitResearch', villageId],
        [eventsCacheKey, 'unitImprovement', villageId],
        [eventsCacheKey, 'troopTraining', villageId],
        [eventsCacheKey, 'animalCageProduction', villageId],
        [eventsCacheKey, 'trapperCageProduction', villageId],
        [eventsCacheKey, 'huntersLodgeHunt', villageId],
        [woundedTroopsCacheKey, villageId],
        [effectsCacheKey],
        [culturePointsCacheKey],
        [occupiableOasisInRangeCacheKey],
        [heroCacheKey],
        [eventsCacheKey, 'heroRevival'],
        [tileTroopsCacheKey],
        [villageTroopsCacheKey],
        [villageUnitCountCacheKey],
        [tradeRoutesCacheKey],
        [eventsCacheKey, 'tradeRoute'],
        [eventsCacheKey, 'resourceTransfer'],
        [trapperCagesCacheKey],
        [troopMovementsCacheKey],
        [villageCelebrationCacheKey, villageId],
        [questsCacheKey, villageId],
        [collectableQuestCountCacheKey, villageId],
        [gatherersHutExpeditionsCacheKey, villageId],
        [eventsCacheKey, 'gatherersHutGatheringTrip', villageId],
        [sentReinforcementsCacheKey],
        [villageRankingsCacheKey],
        [tilesCacheKey],
      ]);
    },
  });

  return (
    <>
      <Button
        variant="destructive"
        size="fit"
        disabled={isPending}
        onClick={() => openModal()}
      >
        {t('Abandon village')}
      </Button>
      <ConfirmationDialog
        open={isOpen}
        title={title}
        description={t(
          'This village will lose its Academy research and all wounded, stationed and travelling troops, including those returning home or on gathering trips. It will also cancel pending research, Smithy improvements, troop training and healing. If this is your hero’s home, your hero will die and any pending revival will be cancelled. Your oldest remaining village will become their new home. Reinforcements from other villages, including visiting heroes, will return home. Troops trapped here will be freed and sent home. This village’s troops trapped elsewhere will be lost. Troops already heading here will turn back on arrival, even if the tile has been resettled. All trade routes to and from this village will be deleted and their scheduled departures cancelled. Incoming merchants will return home with their cargo. Outgoing merchants will deliver their cargo and disband. Neither trip will repeat, even if the tile is resettled. Completed Smithy improvements and the village itself will remain.',
        )}
        confirmLabel={t('Confirm village cleanup')}
        confirmDisabled={isPending}
        onClose={closeModal}
        onConfirm={() => abandonVillage()}
      />
      {isError && <Alert>{t('Could not complete village cleanup.')}</Alert>}
    </>
  );
};

export const AbandonVillage = () => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { playerVillages } = usePlayerVillageListing();

  const {
    name,
    coordinates: { x, y },
  } = currentVillage;
  const nextVillage = playerVillages.find(({ id }) => id !== currentVillage.id);

  return (
    <Section>
      <SectionContent>
        <Text as="h2">{t('Abandon village')}</Text>
        {!nextVillage ? (
          <Alert variant="info">
            {t(
              'You cannot abandon your only village. Found or conquer another village first.',
            )}
          </Alert>
        ) : (
          <>
            <Text>
              {t(
                'Abandoning {{name}} ({{x}} | {{y}}) permanently removes the village from the map. The tile becomes available for settlement.',
                { name, x, y },
              )}
            </Text>
            <Alert>
              {t(
                'You will lose all buildings, stored resources and troops belonging to this village. Its oases will become independent.',
              )}
            </Alert>
            <AbandonVillageConfirmation
              key={currentVillage.id}
              villageId={currentVillage.id}
              nextVillageSlug={nextVillage.slug}
              title={t('Abandon {{name}} ({{x}} | {{y}})?', { name, x, y })}
            />
          </>
        )}
      </SectionContent>
    </Section>
  );
};
