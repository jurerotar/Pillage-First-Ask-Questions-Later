import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { use, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { TradeRoute } from '@pillage-first/types/models/trade-route';
import { Bookmark } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/bookmark';
import { MarketplaceTradeRouteForm } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/marketplace/components/marketplace-trade-route-form';
import { SavedTradeRoutes } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/marketplace/components/saved-trade-routes';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { useMarketplaceMerchants } from 'app/(game)/(...village-slug)/features/send-resources/hooks/use-marketplace-merchants';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { usePlayerVillageListing } from 'app/(game)/(...village-slug)/hooks/use-player-village-listing';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { tradeRoutesCacheKey } from 'app/(game)/constants/query-keys';
import { useGameToast } from 'app/(game)/hooks/use-game-toast';
import { ApiContext } from 'app/(game)/providers/api-context';
import { Text } from 'app/components/text';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';
import { invalidateQueries } from 'app/utils/react-query';
import {
  createTradeRouteFormSchema,
  getDefaultTradeRouteFormValues,
  getTradeRouteFormValues,
  getTradeRouteRequestBody,
  type MarketplaceTradeRouteFormValues,
} from './utils/trade-route-form';

export const MarketplaceTradeRoutes = () => {
  const { t } = useTranslation();
  const gameToast = useGameToast();
  const { apiClient } = use(ApiContext);
  const { currentVillage } = useCurrentVillage();
  const { playerVillages } = usePlayerVillageListing();
  const { merchant, marketplaceLevel } = useMarketplaceMerchants();
  const createFormSectionRef = useRef<HTMLDivElement>(null);
  const { data: tradeRoutes } = useSuspenseQuery({
    queryKey: [tradeRoutesCacheKey, currentVillage.id],
    queryFn: async () => {
      const { data } = await apiClient.get('/tiles/:tileId/trade-routes', {
        path: { tileId: currentVillage.tileId },
      });

      return data;
    },
  });

  const [editingTradeRoute, setEditingTradeRoute] = useState<TradeRoute | null>(
    null,
  );

  const targetVillages = useMemo(() => {
    return playerVillages.filter((village) => village.id !== currentVillage.id);
  }, [currentVillage.id, playerVillages]);

  const totalCapacity = marketplaceLevel * merchant.merchantCapacity;
  const capacityResources = useMemo(
    () => ({
      wood: totalCapacity,
      clay: totalCapacity,
      iron: totalCapacity,
      wheat: totalCapacity,
    }),
    [totalCapacity],
  );

  const formSchema = useMemo(
    () =>
      createTradeRouteFormSchema(
        targetVillages.map((village) => village.id),
        totalCapacity,
      ),
    [targetVillages, totalCapacity],
  );
  const createForm = useForm<MarketplaceTradeRouteFormValues>({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: getDefaultTradeRouteFormValues(),
  });
  const editForm = useForm<MarketplaceTradeRouteFormValues>({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: getDefaultTradeRouteFormValues(),
  });

  const { mutate: createTradeRoute, isPending } = useMutation({
    mutationFn: async (values: MarketplaceTradeRouteFormValues) => {
      await apiClient.post('/tiles/:tileId/trade-routes', {
        path: {
          tileId: currentVillage.tileId,
        },
        body: getTradeRouteRequestBody(values, targetVillages),
      });
    },
    onSuccess: async (_, __, ___, context) => {
      createForm.reset(getDefaultTradeRouteFormValues());
      gameToast('trade-route-scheduled', t('Trade route scheduled'), {
        variant: 'success',
      });

      await invalidateQueries(context, [
        [tradeRoutesCacheKey, currentVillage.id],
      ]);
    },
    onError: () => {
      gameToast(
        'trade-route-schedule-failed',
        t('Trade route could not be scheduled'),
        { variant: 'error' },
      );
    },
  });

  const { mutate: updateTradeRoute, isPending: isUpdatePending } = useMutation({
    mutationFn: async (values: MarketplaceTradeRouteFormValues) => {
      await apiClient.patch('/trade-routes/:routeId', {
        path: {
          routeId: editingTradeRoute!.id,
        },
        body: getTradeRouteRequestBody(values, targetVillages),
      });
    },
    onSuccess: async (_, __, ___, context) => {
      setEditingTradeRoute(null);
      editForm.reset(getDefaultTradeRouteFormValues());
      gameToast('trade-route-updated', t('Trade route updated'), {
        variant: 'success',
      });

      await invalidateQueries(context, [
        [tradeRoutesCacheKey, currentVillage.id],
      ]);
    },
    onError: () => {
      gameToast(
        'trade-route-update-failed',
        t('Trade route could not be updated'),
        { variant: 'error' },
      );
    },
  });

  const startEditingTradeRoute = (route: TradeRoute) => {
    setEditingTradeRoute(route);
    editForm.reset(getTradeRouteFormValues(route));
  };

  const duplicateTradeRoute = (route: TradeRoute) => {
    createForm.reset(getTradeRouteFormValues(route));
    createFormSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  const cancelEditingTradeRoute = () => {
    setEditingTradeRoute(null);
    editForm.reset(getDefaultTradeRouteFormValues());
  };

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Trade routes')}</Text>}>
          <Bookmark tab="trade-routes" />
          <InformationPopover ariaLabel={t('Trade routes')}>
            <Text>
              {t(
                'Schedule recurring marketplace transfers from this village to one of your other villages. Each transfer sends up to the delivery amounts while keeping the minimum resources and free merchants set under Advanced. Departures with no surplus resources or not enough free merchants are skipped. Pause a route to stop future departures while keeping its settings. Transfers already in progress will continue.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent>
        <SavedTradeRoutes
          isCreating={isPending}
          merchant={merchant}
          routes={tradeRoutes}
          onDuplicate={duplicateTradeRoute}
          onEdit={startEditingTradeRoute}
        />
      </SectionContent>
      <div ref={createFormSectionRef}>
        <SectionContent>
          <Text as="h3">{t('Create new trade route')}</Text>
          <MarketplaceTradeRouteForm
            capacityResources={capacityResources}
            form={createForm}
            isSubmitting={isPending}
            marketplaceLevel={marketplaceLevel}
            merchant={merchant}
            onSubmit={createTradeRoute}
            submitLabel={t('Create trade route')}
            targetVillages={targetVillages}
            totalCapacity={totalCapacity}
          />
        </SectionContent>
      </div>
      <Dialog
        open={editingTradeRoute !== null}
        onOpenChange={(open) => {
          if (!open) {
            cancelEditingTradeRoute();
          }
        }}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t('Edit trade route')}</DialogTitle>
          </DialogHeader>
          <MarketplaceTradeRouteForm
            capacityResources={capacityResources}
            form={editForm}
            isSubmitting={isUpdatePending}
            marketplaceLevel={marketplaceLevel}
            merchant={merchant}
            onCancel={cancelEditingTradeRoute}
            onSubmit={updateTradeRoute}
            submitLabel={t('Save changes')}
            targetVillages={targetVillages}
            totalCapacity={totalCapacity}
          />
        </DialogContent>
      </Dialog>
    </Section>
  );
};
