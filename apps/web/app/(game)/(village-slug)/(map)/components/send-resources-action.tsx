import { useTranslation } from 'react-i18next';
import type { OccupiedOccupiableTile } from '@pillage-first/types/models/tile';
import { useMarketplaceMerchants } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/hooks/use-marketplace-merchants';
import { Button } from 'app/components/ui/button';
import { DisabledTileAction } from './disabled-tile-action';

type SendResourcesActionProps = {
  tile: OccupiedOccupiableTile;
  onSendResources: (tile: OccupiedOccupiableTile) => void;
};

export const SendResourcesAction = ({
  tile,
  onSendResources,
}: SendResourcesActionProps) => {
  const { t } = useTranslation();
  const { marketplaceLevel, availableMerchantAmount } =
    useMarketplaceMerchants();

  const reasons: string[] = [];

  if (marketplaceLevel <= 0) {
    reasons.push(
      t(
        'You need a Marketplace of level 1 or higher before you can send resources',
      ),
    );
  }

  if (availableMerchantAmount <= 0) {
    reasons.push(
      t('You need at least 1 free merchant before you can send resources'),
    );
  }

  if (reasons.length) {
    return (
      <DisabledTileAction
        label={t('Send resources')}
        reasons={reasons}
      />
    );
  }

  return (
    <Button
      variant="textLink"
      onClick={() => onSendResources(tile)}
    >
      {t('Send resources')}
    </Button>
  );
};
