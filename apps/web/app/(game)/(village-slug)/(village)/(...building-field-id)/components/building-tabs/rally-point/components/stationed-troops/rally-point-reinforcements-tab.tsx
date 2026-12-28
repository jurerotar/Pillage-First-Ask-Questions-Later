import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { IoReturnUpForwardOutline } from 'react-icons/io5';
import { TbMapPinDown } from 'react-icons/tb';
import { useSearchParams } from 'react-router';
import { sortTroops } from '@pillage-first/game-assets/utils/troops';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import { usePlayerVillages } from 'app/(game)/(village-slug)/(players)/(...player-slug)/hooks/use-player-villages';
import { RelocateTroopsModal } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/stationed-troops/relocate-troops-modal';
import { ReturnReinforcementsModal } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/stationed-troops/return-reinforcements-modal';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { useVillageTroops } from 'app/(game)/(village-slug)/hooks/use-village-troops';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import {
  UnitTable,
  UnitTableRow,
  UnitTableTitle,
  UnitTableUnitIcons,
  UnitTableWheatConsumption,
} from 'app/(game)/components/unit-table';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Pagination } from 'app/components/ui/pagination';
import { useDialog } from 'app/hooks/use-dialog';
import type { ReinforcementDialogData } from './reinforcement-types';

export const RallyPointReinforcementsTab = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const tribe = useTribe();
  const { currentVillage } = useCurrentVillage();
  const { playerVillages } = usePlayerVillages(currentVillage.playerId);
  const { villageTroops } = useVillageTroops();
  const {
    isOpen: isReturnModalOpen,
    openModal: openReturnModal,
    closeModal: closeReturnModal,
    data: returnModalData,
  } = useDialog<ReinforcementDialogData>();
  const {
    isOpen: isRelocateModalOpen,
    openModal: openRelocateModal,
    closeModal: closeRelocateModal,
    data: relocateModalData,
  } = useDialog<ReinforcementDialogData>();

  const reinforcements = useMemo(() => {
    const villagesByTileId = new Map(
      playerVillages.map((village) => [village.tileId, village] as const),
    );
    type VillageTroop = (typeof villageTroops)[number];
    const troopsBySource = new Map<
      VillageTroop['sourceTileId'],
      VillageTroop[]
    >();

    for (const troop of villageTroops) {
      if (troop.sourceTileId === currentVillage.tileId) {
        continue;
      }

      const sourceTroops = troopsBySource.get(troop.sourceTileId) ?? [];
      sourceTroops.push(troop);
      troopsBySource.set(troop.sourceTileId, sourceTroops);
    }

    return [...troopsBySource.entries()].map(([sourceTileId, troops]) => {
      const firstNonHeroTroop = troops.find(({ unitId }) => unitId !== 'HERO');
      const sourceTileType = troops[0]?.sourceTileType ?? null;
      const sourceTribe = firstNonHeroTroop
        ? (() => {
            const unitTribe = getUnitDefinition(firstNonHeroTroop.unitId).tribe;

            return unitTribe === 'all' ? tribe : unitTribe;
          })()
        : tribe;

      return {
        sourceTileId,
        sourceVillageName:
          villagesByTileId.get(sourceTileId)?.name ?? t('Oasis'),
        sourceTileType,
        canRelocate: troops[0]?.canRelocate ?? false,
        tribe: sourceTribe,
        troops,
        sortedTroops: sortTroops(sourceTribe, troops),
      };
    });
  }, [currentVillage.tileId, playerVillages, t, tribe, villageTroops]);

  const page = Number.parseInt(
    searchParams.get('reinforcements-page') ?? '1',
    10,
  );
  const pagination = usePagination(reinforcements, 20, page);

  const handlePageChange = (newPage: number | ((prev: number) => number)) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      const nextPage = typeof newPage === 'function' ? newPage(page) : newPage;
      next.set('reinforcements-page', nextPage.toString());
      return next;
    });
  };

  const selectedReturnSourceReinforcements = returnModalData?.tileId
    ? (reinforcements.find(
        ({ sourceTileId }) => sourceTileId === returnModalData?.tileId,
      ) ?? null)
    : null;

  const selectedRelocateSourceReinforcements = relocateModalData?.tileId
    ? (reinforcements.find(
        ({ canRelocate, sourceTileId }) =>
          canRelocate && sourceTileId === relocateModalData?.tileId,
      ) ?? null)
    : null;

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Reinforcements')}</Text>}>
          <InformationPopover ariaLabel={t('Reinforcements')}>
            <Text>
              {t(
                'These are reinforcements from other villages currently stationed here under your protection.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent>
        {reinforcements.length === 0 ? (
          <Text>{t('No reinforcements stationed in this village.')}</Text>
        ) : (
          <>
            {pagination.currentPageItems.map(
              ({
                canRelocate,
                sourceTileId,
                sourceVillageName,
                tribe,
                sortedTroops,
              }) => (
                <UnitTable
                  key={sourceTileId}
                  tribe={tribe}
                >
                  <UnitTableTitle>
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        {t('Reinforcements from {{villageName}}', {
                          villageName: sourceVillageName,
                        })}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          data-tooltip-id="general-tooltip"
                          data-tooltip-content={t('Return reinforcements')}
                          onClick={() =>
                            openReturnModal({ tileId: sourceTileId })
                          }
                        >
                          <IoReturnUpForwardOutline className="size-4" />
                        </Button>
                        {canRelocate && (
                          <Button
                            variant="outline"
                            size="sm"
                            data-tooltip-id="general-tooltip"
                            data-tooltip-content={t(
                              'Convert reinforcements to relocated troops',
                            )}
                            onClick={() =>
                              openRelocateModal({ tileId: sourceTileId })
                            }
                          >
                            <TbMapPinDown className="size-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </UnitTableTitle>
                  <UnitTableUnitIcons />
                  <UnitTableRow
                    label={t('Troops')}
                    troops={sortedTroops}
                  />
                  <UnitTableWheatConsumption troops={sortedTroops} />
                </UnitTable>
              ),
            )}
            <div className="flex w-full justify-end">
              <Pagination
                {...pagination}
                setPage={handlePageChange}
              />
            </div>
          </>
        )}
      </SectionContent>

      {selectedReturnSourceReinforcements && (
        <ReturnReinforcementsModal
          isOpen={isReturnModalOpen}
          onClose={closeReturnModal}
          title={t('Return reinforcements')}
          tribe={selectedReturnSourceReinforcements.tribe}
          tileId={selectedReturnSourceReinforcements.sourceTileId}
          troops={selectedReturnSourceReinforcements.troops}
        />
      )}

      {selectedRelocateSourceReinforcements && (
        <RelocateTroopsModal
          isOpen={isRelocateModalOpen}
          onClose={closeRelocateModal}
          title={t('Convert reinforcements to relocated troops')}
          tribe={selectedRelocateSourceReinforcements.tribe}
          sourceTileId={selectedRelocateSourceReinforcements.sourceTileId}
          troops={selectedRelocateSourceReinforcements.troops}
        />
      )}
    </Section>
  );
};
