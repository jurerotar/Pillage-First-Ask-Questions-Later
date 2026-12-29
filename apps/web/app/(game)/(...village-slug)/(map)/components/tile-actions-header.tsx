import { useTranslation } from 'react-i18next';
import type { Tile } from '@pillage-first/types/models/tile';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';

type TileActionsHeaderProps = {
  tile: Tile;
  onCenterMap: (coordinates: Tile['coordinates']) => void;
};

export const TileActionsHeader = ({
  tile,
  onCenterMap,
}: TileActionsHeaderProps) => {
  const { t } = useTranslation();

  return (
    <>
      <Text as="h3">{t('Actions')}</Text>
      <Button
        variant="textLink"
        onClick={() => onCenterMap(tile.coordinates)}
      >
        {t('Center map')}
      </Button>
    </>
  );
};
