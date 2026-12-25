import { Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { Tile } from '@pillage-first/types/models/tile';
import { FarmListTroopsForm } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/farm-list/farm-list-troops-form';
import { useFarmListTargets } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/hooks/use-farm-list-targets';
import { useFarmLists } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/hooks/use-farm-lists';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';
import { Label } from 'app/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'app/components/ui/select';
import { Skeleton } from 'app/components/ui/skeleton';

const MAX_FARM_LIST_TARGETS = 100;

type FarmList = ReturnType<typeof useFarmLists>['farmLists'][number];

const isFarmListFull = ({ targetCount }: FarmList) => {
  return targetCount >= MAX_FARM_LIST_TARGETS;
};

const NoFarmLists = () => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();

  const rallyPoint = currentVillage.buildingFields.find(
    ({ buildingId, level }) => buildingId === 'RALLY_POINT' && level > 0,
  );

  return (
    <div className="flex flex-col gap-2">
      <Text>{t("You don't have any farm lists yet.")}</Text>
      {rallyPoint ? (
        <Link
          className={buttonVariants({ variant: 'textLink' })}
          to={`../village/${rallyPoint.id}?tab=farm-list`}
        >
          {t('Create a farm list')}
        </Link>
      ) : (
        <Text className="text-muted-foreground">
          {t('Build a level 1 Rally Point to create a farm list.')}
        </Text>
      )}
    </div>
  );
};

type FarmListTargetFormProps = {
  farmList: FarmList;
  tileId: Tile['id'];
};

const FarmListTargetForm = ({ farmList, tileId }: FarmListTargetFormProps) => {
  const { t } = useTranslation();
  const { targets } = useFarmListTargets(farmList.id);
  const {
    addTileToFarmList,
    isAddingTileToFarmList,
    updateFarmListTile,
    isUpdatingFarmListTile,
    removeTileFromFarmList,
    isRemovingTileFromFarmList,
  } = useFarmLists();

  const target = targets.find((target) => target.tileId === tileId);

  if (target) {
    return (
      <FarmListTroopsForm
        key="edit"
        initialTroops={target.troops}
        submitLabel={t('Save')}
        isSubmitDisabled={isUpdatingFarmListTile || isRemovingTileFromFarmList}
        onSubmit={(troops) =>
          updateFarmListTile({ farmListId: farmList.id, tileId, troops })
        }
        secondaryAction={
          <Button
            size="fit"
            variant="destructive"
            disabled={isRemovingTileFromFarmList}
            onClick={() =>
              removeTileFromFarmList({ farmListId: farmList.id, tileId })
            }
          >
            {t('Remove from farm list')}
          </Button>
        }
      />
    );
  }

  if (isFarmListFull(farmList)) {
    return (
      <Text className="text-muted-foreground">
        {t('This farm list is full.')}
      </Text>
    );
  }

  return (
    <FarmListTroopsForm
      key="add"
      // Targets of the same list usually get the same troops.
      initialTroops={targets[0]?.troops ?? {}}
      submitLabel={t('Add to farm list')}
      isSubmitDisabled={isAddingTileToFarmList}
      onSubmit={(troops) =>
        addTileToFarmList({ farmListId: farmList.id, tileId, troops })
      }
    />
  );
};

type TileModalFarmListProps = {
  tile: Tile;
};

export const TileModalFarmList = ({ tile }: TileModalFarmListProps) => {
  const { t } = useTranslation();
  const { farmLists } = useFarmLists();
  const { playerVillages } = usePlayerVillageListing();
  const [selectedFarmListId, setSelectedFarmListId] = useState<number | null>(
    () =>
      (farmLists.find((list) => !isFarmListFull(list)) ?? farmLists[0])?.id ??
      null,
  );

  const selectedFarmList = farmLists.find(
    ({ id }) => id === selectedFarmListId,
  );

  if (!selectedFarmList) {
    return <NoFarmLists />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor={`farm-list-${tile.id}`}>{t('Farm List')}</Label>
        <Select
          value={selectedFarmList.id.toString()}
          onValueChange={(value) =>
            setSelectedFarmListId(Number.parseInt(value, 10))
          }
        >
          <SelectTrigger
            id={`farm-list-${tile.id}`}
            className="w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {farmLists.map((farmList) => (
              <SelectItem
                key={farmList.id}
                value={farmList.id.toString()}
              >
                {farmList.name} (
                {
                  playerVillages.find(({ id }) => id === farmList.villageId)
                    ?.name
                }
                ) - {farmList.targetCount}/{MAX_FARM_LIST_TARGETS}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Suspense fallback={<Skeleton className="h-9 w-full" />}>
        <FarmListTargetForm
          key={selectedFarmList.id}
          farmList={selectedFarmList}
          tileId={tile.id}
        />
      </Suspense>
    </div>
  );
};
