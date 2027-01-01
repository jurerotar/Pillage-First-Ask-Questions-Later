import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type {
  OccupiedOasisTile,
  OccupiedOccupiableTile,
} from '@pillage-first/types/models/tile';
import { ReputationBadge } from 'app/(game)/(...village-slug)/components/reputation-badge';
import { useReputations } from 'app/(game)/(...village-slug)/hooks/use-reputations';
import { Text } from 'app/components/text';

type TileModalPlayerInfoProps = {
  tile: OccupiedOasisTile | OccupiedOccupiableTile;
};

export const TileModalPlayerInfo = ({ tile }: TileModalPlayerInfoProps) => {
  const { t } = useTranslation();
  const { getReputation } = useReputations();

  const { tribe, name, faction, slug } = tile.owner;
  const { population } = tile.ownerVillage;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex">
        {t('Player')} -
        <Text
          className="ml-1"
          variant="link"
        >
          <Link to={`../players/${slug}`}>{name}</Link>
        </Text>
      </div>
      {faction !== 'player' && (
        <>
          <span>
            {t('Faction')} - {t(`FACTIONS.${faction.toUpperCase()}`)}
          </span>
          <span>
            {t('Reputation')} -{' '}
            <ReputationBadge
              reputationLevel={getReputation(faction).reputationLevel}
            />
          </span>
        </>
      )}
      <span>
        {t('Tribe')} - {t(`TRIBES.${tribe.toUpperCase()}`)}
      </span>
      <span>
        {t('Population')} - {population}
      </span>
    </div>
  );
};
