import { useMutation } from '@tanstack/react-query';
import { use, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { LuEllipsis } from 'react-icons/lu';
import { Link } from 'react-router';
import type { TradeRoute } from '@pillage-first/types/models/trade-route';
import { OverflowContainer } from 'app/(game)/(...village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(...village-slug)/components/countdown';
import type { useMarketplaceMerchants } from 'app/(game)/(...village-slug)/features/send-resources/hooks/use-marketplace-merchants';
import {
  getMerchantAmount,
  resourceTypes,
} from 'app/(game)/(...village-slug)/features/send-resources/utils/resources';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { usePlayerVillageListing } from 'app/(game)/(...village-slug)/hooks/use-player-village-listing';
import { tradeRoutesCacheKey } from 'app/(game)/constants/query-keys';
import { useGameToast } from 'app/(game)/hooks/use-game-toast';
import { ApiContext } from 'app/(game)/providers/api-context';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { ConfirmationDialog } from 'app/components/ui/confirmation-dialog';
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

type SavedTradeRoutesProps = {
  isCreating: boolean;
  merchant: ReturnType<typeof useMarketplaceMerchants>['merchant'];
  onDuplicate: (route: TradeRoute) => void;
  onEdit: (route: TradeRoute) => void;
  routes: TradeRoute[];
};

export const SavedTradeRoutes = ({
  isCreating,
  merchant,
  onDuplicate,
  onEdit,
  routes,
}: SavedTradeRoutesProps) => {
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
