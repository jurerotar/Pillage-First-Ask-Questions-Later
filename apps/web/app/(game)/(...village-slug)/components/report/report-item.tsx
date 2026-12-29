import { useTranslation } from 'react-i18next';
import { getItemDefinition } from '@pillage-first/game-assets/utils/items';
import { ItemTooltip } from 'app/(game)/(...village-slug)/components/item-tooltip';
import { useIntl } from 'app/hooks/use-intl';

type ReportItemProps = {
  itemId: number;
  itemAmount: number;
};

export const ReportItem = ({ itemId, itemAmount }: ReportItemProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const item = getItemDefinition(itemId);

  return (
    <span className="inline-flex items-center gap-1">
      <span>{formatNumber(itemAmount)}x</span>
      <ItemTooltip item={item}>{t(`ITEMS.${item.name}.NAME`)}</ItemTooltip>
    </span>
  );
};
