import { useTranslation } from 'react-i18next';
import { Icon } from 'app/components/icon';
import { useIntl } from 'app/hooks/use-intl';

type AuctionPriceProps = {
  price: number;
  maximum?: number;
};

export const AuctionPrice = ({ price, maximum }: AuctionPriceProps) => {
  const { formatNumber } = useIntl();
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
