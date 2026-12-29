import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { use, useMemo, useRef, useState } from 'react';
import {
  type DefaultValues,
  type UseFormReturn,
  useForm,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { LuEllipsis } from 'react-icons/lu';
import { Link } from 'react-router';
import type { TradeRoute } from '@pillage-first/types/models/trade-route';
import { Bookmark } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/tabs/bookmark';
import {
  OverflowContainer,
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { ResourceSelector } from 'app/(game)/(village-slug)/features/send-resources/components/resource-selector';
import { TargetVillageSelector } from 'app/(game)/(village-slug)/features/send-resources/components/target-village-selector';
import { useMarketplaceMerchants } from 'app/(game)/(village-slug)/features/send-resources/hooks/use-marketplace-merchants';
import {
  emptyResources,
  getMerchantAmount,
  resourceTypes,
} from 'app/(game)/(village-slug)/features/send-resources/utils/resources';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { tradeRoutesCacheKey } from 'app/(game)/constants/query-keys';
import { useGameToast } from 'app/(game)/hooks/use-game-toast';
import { ApiContext } from 'app/(game)/providers/api-context';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { ConfirmationDialog } from 'app/components/ui/confirmation-dialog';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';
import { Form } from 'app/components/ui/form';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useDialog } from 'app/hooks/use-dialog';
import { useIntl } from 'app/hooks/use-intl';
import { invalidateQueries } from 'app/utils/react-query';
import { formatTime } from 'app/utils/time';
import { TradeRouteAdvancedOptions } from './components/trade-route-advanced-options';
import { TradeRouteIntervalSelector } from './components/trade-route-interval-selector';
import { TradeRouteStartTimeSelector } from './components/trade-route-start-time-selector';
import {
  createTradeRouteFormSchema,
  type MarketplaceTradeRouteFormValues,
} from './utils/trade-route-form';

const DEFAULT_INTERVAL_HOURS = 24;
const HOUR_IN_MILLISECONDS = 60 * 60 * 1000;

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

const getTradeRouteFormValues = (
  route: TradeRoute,
): MarketplaceTradeRouteFormValues => ({
  resources: route.resources,
  minimumResources: route.minimumResources,
  minimumMerchants: route.minimumMerchants,
  targetVillageId: route.targetVillageId,
  startHour: new Date(route.startsAt).getHours(),
  startMinute: new Date(route.startsAt).getMinutes(),
  intervalHours: Math.floor(route.interval / HOUR_IN_MILLISECONDS),
  intervalMinutes: Math.floor((route.interval % HOUR_IN_MILLISECONDS) / 60_000),
});

const getDefaultTradeRouteFormValues =
  (): DefaultValues<MarketplaceTradeRouteFormValues> => ({
    resources: emptyResources,
    minimumResources: emptyResources,
    minimumMerchants: 0,
    startHour: new Date().getHours(),
    startMinute: 0,
    intervalHours: DEFAULT_INTERVAL_HOURS,
    intervalMinutes: 0,
  });

const MarketplaceTradeRouteForm = ({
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

          <TradeRouteStartTimeSelector />
          <TradeRouteIntervalSelector />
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

const SavedTradeRoutes = ({
  isCreating,
  merchant,
  onDuplicate,
  onEdit,
  routes,
}: {
  isCreating: boolean;
  merchant: ReturnType<typeof useMarketplaceMerchants>['merchant'];
  onDuplicate: (route: TradeRoute) => void;
  onEdit: (route: TradeRoute) => void;
  routes: TradeRoute[];
}) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const gameToast = useGameToast();
  const { apiClient } = use(ApiContext);
  const { currentVillage } = useCurrentVillage();
  const { playerVillages } = usePlayerVillageListing();

  const villageById = useMemo(() => {
    return new Map(playerVillages.map((village) => [village.id, village]));
  }, [playerVillages]);

  const routesByTargetVillage = useMemo(() => {
    const groups = new Map<number, TradeRoute[]>();

    for (const route of routes) {
      const group = groups.get(route.targetVillageId) ?? [];
      group.push(route);
      groups.set(route.targetVillageId, group);
    }

    return Array.from(groups, ([targetVillageId, villageRoutes]) => ({
      targetVillageId,
      village: villageById.get(targetVillageId)!,
      villageRoutes,
    }));
  }, [routes, villageById]);

  const {
    data: routeToDelete,
    openModal: requestDeletion,
    closeModal: cancelDeletion,
  } = useDialog<{
    id: number;
    destination: string;
  }>();

  const { mutate: deleteTradeRoute, isPending } = useMutation({
    mutationFn: async (routeId: number) => {
      await apiClient.delete('/trade-routes/:routeId', {
        path: {
          routeId,
        },
      });
    },
    onSuccess: async (_, __, ___, context) => {
      gameToast('trade-route-deleted', t('Trade route deleted'), {
        variant: 'success',
      });

      await invalidateQueries(context, [
        [tradeRoutesCacheKey, currentVillage.id],
      ]);
    },
    onError: () => {
      gameToast(
        'trade-route-delete-failed',
        t('Trade route could not be deleted'),
        { variant: 'error' },
      );
    },
  });

  const { mutate: togglePaused, isPending: isPausePending } = useMutation({
    mutationFn: async (route: TradeRoute) => {
      await apiClient.patch('/trade-routes/:routeId/paused', {
        path: { routeId: route.id },
        body: { paused: !route.paused },
      });
    },
    onSuccess: async (_, route, ___, context) => {
      gameToast(
        route.paused ? 'trade-route-resumed' : 'trade-route-paused',
        route.paused ? t('Trade route resumed') : t('Trade route paused'),
        { variant: 'success' },
      );

      await invalidateQueries(context, [
        [tradeRoutesCacheKey, currentVillage.id],
      ]);
    },
    onError: () => {
      gameToast(
        'trade-route-toggle-failed',
        t('Trade route could not be updated'),
        { variant: 'error' },
      );
    },
  });

  if (routes.length === 0) {
    return (
      <OverflowContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>
                {t('Resources')} / {t('Minimum')}
              </TableHeaderCell>
              <TableHeaderCell>
                {t('Merchants')} / {t('Minimum')}
              </TableHeaderCell>
              <TableHeaderCell>{t('Interval')}</TableHeaderCell>
              <TableHeaderCell>{t('Next transfer')}</TableHeaderCell>
              <TableHeaderCell>{t('Actions')}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell colSpan={5}>{t('No saved trade routes')}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </OverflowContainer>
    );
  }

  return (
    <div className="space-y-6">
      {routesByTargetVillage.map(
        ({ targetVillageId, village, villageRoutes }) => (
          <div
            key={targetVillageId}
            className="space-y-3"
          >
            <Text
              variant="link"
              className="font-medium"
            >
              <Link
                to={`../map?x=${village.coordinates.x}&y=${village.coordinates.y}`}
              >
                {village.name} ({village.coordinates.x} |{' '}
                {village.coordinates.y})
              </Link>
            </Text>

            <OverflowContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>
                      {t('Resources')} / {t('Minimum')}
                    </TableHeaderCell>
                    <TableHeaderCell>
                      {t('Merchants')} / {t('Minimum')}
                    </TableHeaderCell>
                    <TableHeaderCell>{t('Interval')}</TableHeaderCell>
                    <TableHeaderCell>{t('Next transfer')}</TableHeaderCell>
                    <TableHeaderCell>{t('Actions')}</TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {villageRoutes.map((route) => (
                    <TableRow key={route.id}>
                      <TableCell>
                        <span className="grid grid-cols-4 lg:grid-cols-2 justify-items-center gap-2">
                          {resourceTypes.map((resource) => (
                            <span
                              key={resource}
                              className="flex items-center gap-1 whitespace-nowrap"
                            >
                              <Icon
                                type={resource}
                                className="size-5"
                              />
                              {formatNumber(route.resources[resource])}
                              <span className="text-muted-foreground">
                                /{' '}
                                {formatNumber(route.minimumResources[resource])}
                              </span>
                            </span>
                          ))}
                        </span>
                      </TableCell>
                      <TableCell>
                        {formatNumber(
                          getMerchantAmount(
                            route.resources,
                            merchant.merchantCapacity,
                          ),
                        )}
                        <span className="text-muted-foreground">
                          {' '}
                          / {formatNumber(route.minimumMerchants)}
                        </span>
                      </TableCell>
                      <TableCell>{formatTime(route.interval)}</TableCell>
                      <TableCell>
                        {route.paused ? (
                          t('Paused')
                        ) : route.nextAt !== null ? (
                          <Countdown endsAt={route.nextAt} />
                        ) : (
                          t('Unscheduled')
                        )}
                      </TableCell>
                      <TableCell>
                        <Popover>
                          <PopoverTrigger
                            render={
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                aria-label={t('Actions')}
                                title={t('Actions')}
                              >
                                <LuEllipsis aria-hidden="true" />
                              </Button>
                            }
                          />
                          <PopoverContent
                            align="end"
                            aria-label={t('Actions')}
                            className="w-40"
                          >
                            <div className="flex flex-col gap-1">
                              <PopoverClose
                                render={
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="justify-start"
                                    disabled={isPending || isPausePending}
                                    onClick={() => togglePaused(route)}
                                  >
                                    {route.paused ? t('Resume') : t('Pause')}
                                  </Button>
                                }
                              />
                              <PopoverClose
                                render={
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="justify-start"
                                    onClick={() => onEdit(route)}
                                  >
                                    {t('Edit')}
                                  </Button>
                                }
                              />
                              <PopoverClose
                                render={
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="justify-start"
                                    disabled={
                                      isCreating || isPending || isPausePending
                                    }
                                    onClick={() => onDuplicate(route)}
                                  >
                                    {t('Duplicate')}
                                  </Button>
                                }
                              />
                              <PopoverClose
                                render={
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="justify-start text-destructive"
                                    disabled={isPending || isPausePending}
                                    onClick={() =>
                                      requestDeletion({
                                        id: route.id,
                                        destination: village.name,
                                      })
                                    }
                                  >
                                    {t('Delete')}
                                  </Button>
                                }
                              />
                            </div>
                          </PopoverContent>
                        </Popover>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </OverflowContainer>
          </div>
        ),
      )}
      {routeToDelete && (
        <ConfirmationDialog
          open
          title={t('Delete trade route?')}
          description={t(
            'Deleting this route will stop future transfers to {{village}} on this schedule.',
            { village: routeToDelete.destination },
          )}
          confirmLabel={t('Delete trade route')}
          onClose={cancelDeletion}
          onConfirm={() => deleteTradeRoute(routeToDelete.id)}
        />
      )}
    </div>
  );
};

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
      const targetVillage = targetVillages.find(
        (village) => village.id === values.targetVillageId,
      )!;

      await apiClient.post('/tiles/:tileId/trade-routes', {
        path: {
          tileId: currentVillage.tileId,
        },
        body: {
          targetTileId: targetVillage.tileId,
          resources: values.resources,
          minimumResources: values.minimumResources,
          minimumMerchants: values.minimumMerchants,
          startHour: values.startHour,
          startMinute: values.startMinute,
          intervalHours: values.intervalHours,
          intervalMinutes: values.intervalMinutes,
        },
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
      const targetVillage = targetVillages.find(
        (village) => village.id === values.targetVillageId,
      )!;

      await apiClient.patch('/trade-routes/:routeId', {
        path: {
          routeId: editingTradeRoute!.id,
        },
        body: {
          targetTileId: targetVillage.tileId,
          resources: values.resources,
          minimumResources: values.minimumResources,
          minimumMerchants: values.minimumMerchants,
          startHour: values.startHour,
          startMinute: values.startMinute,
          intervalHours: values.intervalHours,
          intervalMinutes: values.intervalMinutes,
        },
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
