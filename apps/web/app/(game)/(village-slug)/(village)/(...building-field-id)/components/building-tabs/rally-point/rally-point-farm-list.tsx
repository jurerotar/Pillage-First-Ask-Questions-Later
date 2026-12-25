import { Suspense, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FaPen } from 'react-icons/fa6';
import { LuTrash } from 'react-icons/lu';
import { Bookmark } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/bookmark';
import { CreateFarmListModal } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/farm-list/create-farm-list-modal';
import { EditFarmListModal } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/farm-list/edit-farm-list-modal';
import { FarmListTargets } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/farm-list/farm-list-targets';
import { useFarmLists } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/hooks/use-farm-lists';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { ConfirmationDialog } from 'app/components/ui/confirmation-dialog';
import { Skeleton } from 'app/components/ui/skeleton';
import { useDialog } from 'app/hooks/use-dialog';

export const RallyPointFarmList = () => {
  const { t } = useTranslation();
  const {
    isOpen: isCreateFarmListModalOpen,
    openModal: openCreateFarmListModalOpen,
    closeModal: closeCreateFarmListModal,
  } = useDialog();
  const {
    isOpen: isEditFarmListModalOpen,
    openModal: openEditFarmListModalOpen,
    closeModal: closeEditFarmListModal,
    data: editModalData,
  } = useDialog<number>();
  const { farmLists, deleteFarmList } = useFarmLists();
  const {
    data: listToDelete,
    openModal: requestDeletion,
    closeModal: cancelDeletion,
  } = useDialog<(typeof farmLists)[number]>();
  const { playerVillages } = usePlayerVillageListing();
  const [openFarmListIds, setOpenFarmListIds] = useState<number[]>([]);

  const onFarmListToggle = (farmListId: number, isOpen: boolean) => {
    setOpenFarmListIds((previousIds) => {
      const otherIds = previousIds.filter((id) => id !== farmListId);
      return isOpen ? [...otherIds, farmListId] : otherIds;
    });
  };

  const farmListsByVillage = useMemo(() => {
    const grouped: Record<number, typeof farmLists> = {};
    for (const list of farmLists) {
      if (!grouped[list.villageId]) {
        grouped[list.villageId] = [];
      }
      grouped[list.villageId].push(list);
    }
    return grouped;
  }, [farmLists]);

  const villagesWithLists = useMemo(() => {
    return playerVillages.filter((v) => farmListsByVillage[v.id]);
  }, [playerVillages, farmListsByVillage]);

  return (
    <Section>
      <SectionContent>
        <Bookmark tab="farm-list" />
        <InformationPopover ariaLabel={t('Farm List')}>
          <Text>
            {t(
              'The Farm List allows you to manage and send multiple raids quickly and efficiently, saving time and improving resource farming. Each farm list belong to a village and holds up to 100 targets.',
            )}
          </Text>
        </InformationPopover>
        <Text as="h2">{t('Farm List')}</Text>
      </SectionContent>
      <SectionContent>
        <Text className="font-medium">
          {t('You currently have {{count}} farm lists.', {
            count: farmLists.length,
          })}
        </Text>
      </SectionContent>
      {villagesWithLists.length > 0 && (
        <SectionContent>
          {villagesWithLists.map((village) => (
            <div
              key={village.id}
              className="flex flex-col gap-2"
            >
              <Text className="font-semibold px-1">{village.name}</Text>
              <div className="flex flex-col gap-2">
                {farmListsByVillage[village.id].map((list) => (
                  <details
                    key={list.id}
                    className="group border"
                    onToggle={(event) =>
                      onFarmListToggle(list.id, event.currentTarget.open)
                    }
                  >
                    <summary className="flex items-center justify-between p-2 cursor-pointer hover:bg-muted/50 transition-colors list-none">
                      <div className="flex items-center gap-2">
                        <Text className="font-medium">{list.name}</Text>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="font-normal text-muted-foreground">
                          {list.targetCount}/100
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            openEditFarmListModalOpen(list.id);
                          }}
                        >
                          <FaPen className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                          aria-label={t('Delete {{name}}', { name: list.name })}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            requestDeletion(list);
                          }}
                        >
                          <LuTrash className="size-4" />
                        </Button>
                      </div>
                    </summary>
                    <div className="p-2 border-t bg-muted/10">
                      {openFarmListIds.includes(list.id) && (
                        <Suspense
                          fallback={<Skeleton className="h-24 w-full" />}
                        >
                          <FarmListTargets
                            farmListId={list.id}
                            villageCoordinates={village.coordinates}
                          />
                        </Suspense>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            </div>
          ))}
        </SectionContent>
      )}
      <SectionContent>
        <div className="flex justify-end w-full">
          <Button
            size="fit"
            onClick={() => openCreateFarmListModalOpen()}
          >
            {t('Create new list')}
          </Button>
        </div>
      </SectionContent>
      {listToDelete && (
        <ConfirmationDialog
          open
          title={t('Delete farm list?')}
          description={t(
            'Deleting "{{name}}" will permanently remove the list and all its targets.',
            { name: listToDelete.name },
          )}
          confirmLabel={t('Delete farm list')}
          onClose={cancelDeletion}
          onConfirm={() => deleteFarmList(listToDelete.id)}
        />
      )}
      <CreateFarmListModal
        isOpen={isCreateFarmListModalOpen}
        onClose={closeCreateFarmListModal}
      />
      <EditFarmListModal
        isOpen={isEditFarmListModalOpen}
        id={editModalData!}
        onClose={closeEditFarmListModal}
      />
    </Section>
  );
};
