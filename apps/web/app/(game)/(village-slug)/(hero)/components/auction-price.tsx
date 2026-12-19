import { useTranslation } from 'react-i18next';
import { formatNumber } from '@pillage-first/utils/format';
import { Icon } from 'app/components/icon';

type AuctionPriceProps = {
  price: number;
  maximum?: number;
};

export const AuctionPrice = ({ price, maximum }: AuctionPriceProps) => {
  const { t } = useTranslation();

  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap font-normal">
      {formatNumber(price)}
      {maximum !== undefined && `-${formatNumber(maximum)}`}
      <Icon
        type="silver"
        className="size-4 shrink-0"
        role="img"
        aria-label={t('ICONS.silver')}
      />
    </span>
  );
};
