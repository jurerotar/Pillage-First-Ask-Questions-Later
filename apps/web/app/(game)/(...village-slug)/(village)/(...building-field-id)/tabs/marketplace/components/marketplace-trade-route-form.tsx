import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ResourceSelector } from 'app/(game)/(...village-slug)/features/send-resources/components/resource-selector';
import { TargetVillageSelector } from 'app/(game)/(...village-slug)/features/send-resources/components/target-village-selector';
import type { useMarketplaceMerchants } from 'app/(game)/(...village-slug)/features/send-resources/hooks/use-marketplace-merchants';
import type { emptyResources } from 'app/(game)/(...village-slug)/features/send-resources/utils/resources';
import type { usePlayerVillageListing } from 'app/(game)/(...village-slug)/hooks/use-player-village-listing';
import { Button } from 'app/components/ui/button';
import { Form } from 'app/components/ui/form';
import type { MarketplaceTradeRouteFormValues } from '../utils/trade-route-form';
import { TradeRouteAdvancedOptions } from './trade-route-advanced-options';
import { TradeRouteTimeSelector } from './trade-route-time-selector';

type MarketplaceTradeRouteFormProps = {
  capacityResources: typeof emptyResources;
  form: UseFormReturn<MarketplaceTradeRouteFormValues>;
  isSubmitting: boolean;
  marketplaceLevel: number;
  merchant: ReturnType<typeof useMarketplaceMerchants>['merchant'];
  onCancel?: () => void;
  onSubmit: (values: MarketplaceTradeRouteFormValues) => void;
  submitLabel: string;
  targetVillages: ReturnType<typeof usePlayerVillageListing>['playerVillages'];
  totalCapacity: number;
};

export const MarketplaceTradeRouteForm = ({
  capacityResources,
  form,
  isSubmitting,
  marketplaceLevel,
  merchant,
  onCancel,
  onSubmit,
  submitLabel,
  targetVillages,
  totalCapacity,
}: MarketplaceTradeRouteFormProps) => {
  const { t } = useTranslation();
  const selectedResources = form.watch('resources');

  return (
    <Form {...form}>
      <form
        className="space-y-4"
        onSubmit={form.handleSubmit(onSubmit)}
      >
        <ResourceSelector
          availableLabel={t('Capacity')}
          availableResources={capacityResources}
          merchantCapacity={merchant.merchantCapacity}
          selectedResources={selectedResources}
          totalCapacity={totalCapacity}
        />

        <div className="flex gap-2 flex-wrap">
          <TargetVillageSelector targetVillages={targetVillages} />

          <TradeRouteTimeSelector type="start" />
          <TradeRouteTimeSelector type="interval" />
        </div>

        <TradeRouteAdvancedOptions marketplaceLevel={marketplaceLevel} />

        <div className="flex justify-end">
          {onCancel ? (
            <Button
              type="button"
              variant="outline"
              className="mr-2"
              disabled={isSubmitting}
              onClick={onCancel}
            >
              {t('Cancel')}
            </Button>
          ) : null}
          <Button
            type="submit"
            disabled={!form.formState.isValid || isSubmitting}
          >
            {submitLabel}
          </Button>
        </div>
      </form>
    </Form>
  );
};
