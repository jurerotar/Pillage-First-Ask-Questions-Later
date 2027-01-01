import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { TroopMovementItemDto } from '@pillage-first/types/dtos/troop-movement';
import { tileIdToCoordinates } from '@pillage-first/utils/map';
import { CapturedAnimals } from 'app/(game)/(...village-slug)/components/captured-animals';
import {
  UnitTable,
  UnitTableArrivalRow,
  UnitTableContentRow,
  UnitTableLootRow,
  UnitTableRow,
  UnitTableTitle,
  UnitTableUnitIcons,
} from 'app/(game)/(...village-slug)/components/unit-table';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useServer } from 'app/(game)/hooks/use-server';
import { CancelTroopMovementButton } from './cancel-troop-movement-button';

const getMovementBackground = (
  category: TroopMovementItemDto['category'],
): string => {
  switch (category) {
    case 'deploymentOutgoing':
    case 'offensiveMovementOutgoing': {
      return 'bg-yellow-100 dark:bg-yellow-400/40';
    }
    case 'offensiveMovementIncoming': {
      return 'bg-red-100 dark:bg-red-950';
    }
    default: {
      return 'bg-green-100 dark:bg-green-950';
    }
  }
};

const getMovementLabel = (
  type: TroopMovementItemDto['type'],
  outgoing: boolean,
  t: ReturnType<typeof useTranslation>['t'],
) => {
  switch (type) {
    case 'troopMovementReinforcements':
      return outgoing ? t('Reinforcements to') : t('Reinforcements from');
    case 'troopMovementRelocation':
      return outgoing ? t('Relocation to') : t('Relocation from');
    case 'troopMovementAttack':
      return outgoing ? t('Attack against') : t('Attack from');
    case 'troopMovementRaid':
      return outgoing ? t('Raid against') : t('Raid from');
    case 'troopMovementReturn':
      return t('Return from');
    case 'troopMovementScouting':
      return t('Scouting');
    case 'troopMovementAnimalCapture':
      return t('Capture animals');
    case 'troopMovementOasisOccupation':
      return t('Occupy oasis');
    case 'troopMovementFindNewVillage':
      return t('Found village at');
    case 'troopMovementAdventure':
      return t('Adventure');
  }
};

type TileLinkProps = {
  name: string;
  tileId: number;
  mapSize: number;
};

const TileLink = ({ name, tileId, mapSize }: TileLinkProps) => {
  const { x, y } = tileIdToCoordinates(tileId, mapSize);

  return (
    <Link
      to={`../map?x=${x}&y=${y}`}
      className="text-link"
    >
      {name} ({x}|{y})
    </Link>
  );
};

type TroopMovementTableProps = {
  movement: TroopMovementItemDto;
};

export const TroopMovementTable = ({ movement }: TroopMovementTableProps) => {
  const { t } = useTranslation();
  const { loot, capturedAnimals = [] } =
    movement.type === 'troopMovementReturn' ? movement : {};
  const { currentVillage } = useCurrentVillage();
  const { mapSize } = useServer();

  const { category } = movement;
  const showOrigin =
    category === 'deploymentIncoming' ||
    category === 'offensiveMovementIncoming';
  const outgoing = !showOrigin;

  const otherVillage = (() => {
    if (movement.type === 'troopMovementAdventure') {
      return null;
    }

    if (showOrigin) {
      return {
        tileId: movement.originatingTileId,
        name: movement.originatingVillageName ?? t('Oasis'),
      };
    }

    return {
      tileId: movement.targetTileId,
      name: movement.targetVillageName ?? t('Oasis'),
    };
  })();

  return (
    <UnitTable tribe={movement.playerTribe}>
      <UnitTableTitle className={getMovementBackground(category)}>
        <div className="flex items-center justify-between gap-2">
          <span>
            {getMovementLabel(movement.type, outgoing, t)}
            {otherVillage && (
              <>
                {' '}
                <TileLink
                  name={otherVillage.name}
                  tileId={otherVillage.tileId}
                  mapSize={mapSize}
                />
              </>
            )}
          </span>
          {outgoing &&
            movement.playerId === currentVillage.playerId &&
            movement.type !== 'troopMovementReturn' && (
              <CancelTroopMovementButton movement={movement} />
            )}
        </div>
      </UnitTableTitle>
      <UnitTableUnitIcons />
      <UnitTableRow
        label={t('Troops')}
        troops={movement.troops}
      />
      <UnitTableLootRow loot={loot} />
      {capturedAnimals.length > 0 && (
        <UnitTableContentRow label={t('Animals')}>
          <CapturedAnimals animals={capturedAnimals} />
        </UnitTableContentRow>
      )}
      <UnitTableArrivalRow endsAt={movement.resolvesAt} />
    </UnitTable>
  );
};
